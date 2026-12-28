package br.local.fiorino.hibrido;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.net.*;
import java.util.concurrent.*;
import org.json.JSONObject;

/** Local test build. Only the packaged document gets a private native port. */
public final class Main extends Activity {
    private static final String HOST="appassets.androidplatform.net";
    private static final Uri ORIGIN=Uri.parse("https://"+HOST);
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private NativeApi api;
    private WebView web;
    private WebMessagePort port;
    private int page;
    private ValueCallback<Uri[]> chooser;
    private File sheet;
    private int sheetPage,sheetId;
    private static final int PICK=10,SAVE=11,NOTIFY=12,FINE=13,BACKGROUND=14;

    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        api=new NativeApi(this);
        sheet=new File(getCacheDir(),"report.xlsx");
        web=new WebView(this);
        SafeArea.install(this,web);
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(s.getUserAgentString()+" FiorinoTest/"+BuildConfig.VERSION_NAME);
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> result,FileChooserParams params){
                if(chooser!=null)chooser.onReceiveValue(null);
                chooser=result;
                try{
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("image/*"),PICK);
                }catch(ActivityNotFoundException e){chooser=null;result.onReceiveValue(null);}
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){
                Uri uri=request.getUrl();
                if(request.hasGesture() && "https".equals(uri.getScheme()) && "www.openstreetmap.org".equals(uri.getHost())){
                    try{startActivity(new Intent(Intent.ACTION_VIEW,uri));}catch(ActivityNotFoundException ignored){}
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request){
                Uri uri=request.getUrl();
                if("https".equals(uri.getScheme()) && HOST.equals(uri.getAuthority())){
                    String path=uri.getPath();
                    if(path!=null && path.matches("/[a-zA-Z0-9_-]+\\.[a-zA-Z0-9]+")){
                        String ext=path.substring(path.lastIndexOf('.')+1);
                        String mime=switch(ext){
                            case "js" -> "text/javascript";
                            case "html" -> "text/html";
                            case "css" -> "text/css";
                            case "woff2" -> "font/woff2";
                            case "svg" -> "image/svg+xml";
                            case "webmanifest" -> "application/manifest+json";
                            default -> "image/png";
                        };
                        try{return new WebResourceResponse(mime,mime.startsWith("text/")?"UTF-8":null,
                            getAssets().open(path.substring(1)));}catch(IOException ignored){}
                    }
                }else if(!request.isForMainFrame() && "https".equals(uri.getScheme()) &&
                    "tile.openstreetmap.org".equals(uri.getAuthority()) &&
                    uri.getPath().matches("/[0-9]+/[0-9]+/[0-9]+\\.png"))return null;
                return new WebResourceResponse("text/plain","UTF-8",null);
            }
            @Override public void onPageStarted(WebView view,String url,android.graphics.Bitmap icon){
                page++;
                if(port!=null){port.close();port=null;}
            }
            @Override public void onPageFinished(WebView view,String url){
                if(port!=null||!url.startsWith(ORIGIN+"/index.html?")||view.getUrl()==null||!view.getUrl().startsWith(ORIGIN+"/index.html?"))return;
                int target=page;
                WebMessagePort[] pair=view.createWebMessageChannel();
                port=pair[0];
                port.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
                    @Override public void onMessage(WebMessagePort sender,WebMessage message){
                        if(page==target&&!isFinishing()&&!isDestroyed())receive(target,message.getData());
                    }
                });
                view.postWebMessage(new WebMessage("fiorino-native-v1",new WebMessagePort[]{pair[1]}),ORIGIN);
            }
        });
        web.loadUrl(ORIGIN+"/index.html?android=1&version="+BuildConfig.VERSION_NAME+
            ("return".equals(getIntent().getAction())?"&arrival=1":""));
    }
    void send(int target,String message){
        if(target==page&&port!=null&&!isDestroyed())port.postMessage(new WebMessage(message));
    }
    private void reply(int target,int id,Object value){
        runOnUiThread(()->{
            try{send(target,new JSONObject().put("id",id).put(value==null?"error":"value",value==null?"failed":value).toString());}
            catch(Exception ignored){}
        });
    }
    private void receive(int target,String raw){
        try{
            JSONObject m=new JSONObject(raw);
            int id=m.getInt("id");
            String op=m.getString("op");
            switch(op){
                case "locationSettings":
                    reply(target,id,true);
                    permissions();
                    break;
                case "resolvePin":
                    io.execute(()->reply(target,id,expand(m.optString("link"))));
                    break;
                case "sheetStart":
                case "sheetPart":
                    io.execute(()->{
                        try(FileOutputStream out=new FileOutputStream(sheet,op.equals("sheetPart"))){
                            if(op.equals("sheetPart"))out.write(Base64.decode(m.getString("body"),Base64.DEFAULT));
                            reply(target,id,true);
                        }catch(Exception e){reply(target,id,null);}
                    });
                    break;
                case "sheetSave":
                    sheetPage=target;sheetId=id;
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
                        .putExtra(Intent.EXTRA_TITLE,m.getString("name")),SAVE);
                    break;
                default:api.receive(target,raw);
            }
        }catch(Exception ignored){}
    }
    private static String expand(String url){
        for(int i=0;i<3;i++){
            if(!url.matches("https://(maps\\.app\\.goo\\.gl/|goo\\.gl/maps/)[A-Za-z0-9_-]{1,128}/?"))return null;
            HttpURLConnection conn=null;
            try{
                conn=(HttpURLConnection)new URL(url).openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(4000);conn.setReadTimeout(4000);
                String next=conn.getHeaderField("Location");
                if(next==null)return null;
                if(!next.startsWith("https://maps.app.goo.gl/")&&!next.startsWith("https://goo.gl/maps/"))return next;
                url=next.split("\\?",2)[0];
            }catch(IOException e){return null;}
            finally{if(conn!=null)conn.disconnect();}
        }
        return null;
    }
    private boolean granted(String permission){
        return checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED;
    }
    private void permissions(){
        if(Build.VERSION.SDK_INT>=33&&!granted(Manifest.permission.POST_NOTIFICATIONS)){
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},NOTIFY);
        }else if(!granted(Manifest.permission.ACCESS_FINE_LOCATION)){
            requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION,Manifest.permission.ACCESS_FINE_LOCATION},FINE);
        }else if(Build.VERSION.SDK_INT>=29&&!granted(Manifest.permission.ACCESS_BACKGROUND_LOCATION)){
            new AlertDialog.Builder(this).setTitle("Avisar na volta à loja")
                .setMessage("Para detectar a volta com a tela apagada, escolha Permissões → Localização → Permitir o tempo todo. Mantenha a localização precisa. A cerca só é usada durante uma rota aberta.")
                .setNegativeButton("Agora não",null).setPositiveButton("Continuar",(d,w)->{
                    if(Build.VERSION.SDK_INT==29)requestPermissions(new String[]{Manifest.permission.ACCESS_BACKGROUND_LOCATION},BACKGROUND);
                    else settings();
                }).show();
        }else if(!RouteAlarm.allowed(this))settings();
        else{
            Toast.makeText(this,"Permissões concedidas",Toast.LENGTH_SHORT).show();
            syncFence();
        }
    }
    private void settings(){
        startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())));
    }
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] grants){
        super.onRequestPermissionsResult(code,names,grants);
        if(code!=NOTIFY&&code!=FINE&&code!=BACKGROUND)return;
        if(grants.length==0)return;
        if((code==FINE&&!granted(Manifest.permission.ACCESS_FINE_LOCATION))||grants[0]!=PackageManager.PERMISSION_GRANTED){
            new AlertDialog.Builder(this).setMessage("Para receber o aviso, permita notificações e localização precisa o tempo todo nas configurações do aplicativo.")
                .setNegativeButton("Agora não",null).setPositiveButton("Abrir configurações",(d,w)->settings()).show();
        }else permissions();
    }
    @Override protected void onActivityResult(int code,int result,Intent intent){
        super.onActivityResult(code,result,intent);
        Uri uri=result==RESULT_OK&&intent!=null?intent.getData():null;
        if(uri!=null&&!"content".equals(uri.getScheme()))uri=null;
        if(code==PICK&&chooser!=null){
            chooser.onReceiveValue(uri==null?null:new Uri[]{uri});
            chooser=null;
        }else if(code==SAVE){
            final Uri dest=uri;
            final int target=sheetPage,id=sheetId;
            io.execute(()->{
                boolean ok=dest==null;
                if(dest!=null){
                    try(InputStream in=new FileInputStream(sheet);OutputStream out=getContentResolver().openOutputStream(dest)){
                        byte[] block=new byte[32768];
                        int n;
                        while((n=in.read(block))!=-1)out.write(block,0,n);
                        ok=true;
                    }catch(Exception e){ok=false;}
                }
                sheet.delete();
                reply(target,id,ok?true:null);
            });
        }
    }
    private void syncFence(){
        if(port!=null)web.evaluateJavascript("if(typeof storeFence!=='undefined')storeFence.sync()",null);
    }
    @Override protected void onResume(){
        super.onResume();
        web.onResume();
        syncFence();
    }
    @Override protected void onPause(){
        web.onPause();
        super.onPause();
    }
    @Override protected void onDestroy(){
        if(port!=null){port.close();port=null;}
        if(chooser!=null)chooser.onReceiveValue(null);
        if(api!=null)api.close();
        io.shutdown();
        web.destroy();
        super.onDestroy();
    }
}
