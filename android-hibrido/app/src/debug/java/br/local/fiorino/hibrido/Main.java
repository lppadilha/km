package br.local.fiorino.hibrido;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.util.Base64;
import android.webkit.*;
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
    private static final int PICK=10,SAVE=11;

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
                boolean maps=request.isForMainFrame() && "www.google.com".equals(uri.getAuthority())
                        && "/maps/dir/".equals(uri.getPath()) && "1".equals(uri.getQueryParameter("api"));
                if("https".equals(uri.getScheme()) && (maps ||
                        (request.hasGesture() && "www.openstreetmap.org".equals(uri.getHost())))){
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
                case "routeMatrix":
                    io.execute(()->reply(target,id,routeMatrix(m)));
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
    private JSONObject routeMatrix(JSONObject message){
        HttpURLConnection connection=null;
        try{
            URL endpoint=new URL(getString(R.string.site_origin)+"/api/route-matrix");
            connection=(HttpURLConnection)endpoint.openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(6000);
            connection.setReadTimeout(20000);
            connection.setRequestMethod("POST");
            connection.setRequestProperty("X-Route-Plan","1");
            connection.setRequestProperty("Content-Type","application/json");
            connection.setDoOutput(true);
            JSONObject body=new JSONObject().put("points",message.getJSONArray("points"))
                .put("origin",message.getJSONArray("origin"));
            try(OutputStream out=connection.getOutputStream()){
                out.write(body.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
            }
            int status=connection.getResponseCode();
            try(BufferedReader in=new BufferedReader(new InputStreamReader(
                    status==200?connection.getInputStream():connection.getErrorStream(),java.nio.charset.StandardCharsets.UTF_8))){
                StringBuilder text=new StringBuilder();
                for(String line;(line=in.readLine())!=null;)text.append(line);
                return new JSONObject(text.toString());
            }
        }catch(Exception e){return null;}
        finally{if(connection!=null)connection.disconnect();}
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
