package br.local.fiorino.hibrido;

import android.app.Activity;
import android.content.*;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.*;
import android.support.customtabs.ICustomTabsCallback;
import android.support.customtabs.ICustomTabsService;
import android.widget.Toast;
import java.util.LinkedHashSet;

/** Browser-owned storage, Google sign-in and offline service worker. */
public final class Main extends Activity implements ServiceConnection {
    private static final Uri HOME = Uri.parse("https://km-one-teal.vercel.app/?android=1");
    private static final String SERVICE = "android.support.customtabs.action.CustomTabsService";
    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean bound, launched, stopped;
    private String browser;
    private final Runnable fallback = () -> launch(null);

    private final ICustomTabsCallback.Stub callback = new ICustomTabsCallback.Stub() {
        public void onNavigationEvent(int event, Bundle extras) {}
        public void extraCallback(String name, Bundle args) {}
        public Bundle extraCallbackWithResult(String name, Bundle args) {return null;}
        public void onMessageChannelReady(Bundle extras) {}
        public void onPostMessage(String message, Bundle extras) {}
        public void onRelationshipValidationResult(int relation, Uri origin, boolean result, Bundle extras) {}
        public void onActivityResized(int h,int w,Bundle extras) {}
        public void onWarmupCompleted(Bundle extras) {}
        public void onActivityLayout(int left,int top,int right,int bottom,int state,Bundle extras) {}
        public void onMinimized(Bundle extras) {}
        public void onUnminimized(Bundle extras) {}
    };

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (state!=null && state.getBoolean("opened")) {finish();return;}
        Intent web=new Intent(Intent.ACTION_VIEW,Uri.parse("https://www.example.com/")).addCategory(Intent.CATEGORY_BROWSABLE);
        LinkedHashSet<String> candidates=new LinkedHashSet<>();
        ResolveInfo preferred=getPackageManager().resolveActivity(web,android.content.pm.PackageManager.MATCH_DEFAULT_ONLY);
        if (preferred!=null) candidates.add(preferred.activityInfo.packageName);
        candidates.add("com.android.chrome");
        for (ResolveInfo r:getPackageManager().queryIntentActivities(web,0)) candidates.add(r.activityInfo.packageName);
        for(String pkg:candidates){
            Intent service=new Intent(SERVICE).setPackage(pkg);
            if(getPackageManager().resolveService(service,0)==null)continue;
            try {
                bound=bindService(service,this,BIND_AUTO_CREATE);
                if(bound){browser=pkg;handler.postDelayed(fallback,4000);return;}
            } catch(SecurityException ignored){}
        }
        launch(null);
    }

    @Override public void onServiceConnected(ComponentName component,IBinder binder){
        if(launched||isFinishing())return;
        try {
            ICustomTabsService tabs=ICustomTabsService.Stub.asInterface(binder);
            tabs.warmup(0);
            if(tabs.newSession(callback)){launch(callback.asBinder());return;}
        }catch(RemoteException|RuntimeException ignored){}
        launch(null);
    }
    @Override public void onServiceDisconnected(ComponentName component){if(!launched)launch(null);}
    private void launch(IBinder session){
        if(launched||isFinishing())return;
        handler.removeCallbacks(fallback);
        Intent intent=new Intent(Intent.ACTION_VIEW,HOME).addCategory(Intent.CATEGORY_BROWSABLE);
        if(browser!=null)intent.setPackage(browser);
        Bundle flags=new Bundle();
        flags.putBinder("android.support.customtabs.extra.SESSION",session);
        flags.putBoolean("android.support.customtabs.extra.LAUNCH_AS_TRUSTED_WEB_ACTIVITY",session!=null);
        intent.putExtras(flags);
        launched=true;
        try {startActivity(intent);}
        catch(ActivityNotFoundException|SecurityException e){
            try{startActivity(new Intent(Intent.ACTION_VIEW, HOME));}
            catch(RuntimeException missing){Toast.makeText(this,"Instale ou atualize o Chrome para abrir o diário.",Toast.LENGTH_LONG).show();}
            finish();
        }
    }
    @Override protected void onSaveInstanceState(Bundle state){super.onSaveInstanceState(state);state.putBoolean("opened",launched);}
    @Override protected void onStop(){super.onStop();stopped=launched;}
    @Override protected void onRestart(){super.onRestart();if(stopped)finish();}
    @Override protected void onDestroy(){
        handler.removeCallbacks(fallback);
        if(bound)unbindService(this);
        super.onDestroy();
    }
}
