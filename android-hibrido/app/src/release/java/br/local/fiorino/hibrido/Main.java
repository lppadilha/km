package br.local.fiorino.hibrido;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.widget.Toast;

import androidx.browser.customtabs.CustomTabsService;
import androidx.browser.customtabs.CustomTabsCallback;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.browser.customtabs.CustomTabsServiceConnection;
import androidx.browser.customtabs.CustomTabsSession;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;

import java.util.ArrayList;
import java.util.LinkedHashSet;

/** Native Android entry point. Only the configured Vercel origin is launched. */
public final class Main extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable timeout = () -> launch(null);
    private boolean bound;
    private boolean launched;
    private boolean stopped;
    private String provider;
    private Uri home;
    private Uri origin;
    private NativeApi api;
    private CustomTabsSession session;
    private boolean verified, loaded, connected;
    private int page;
    void send(int target,String message){
        if(page==target && loaded && verified && session!=null && !isDestroyed())
            session.postMessage(message,null);
    }
    private void requestChannel(){
        if(session!=null && verified && loaded && !connected)
            connected=session.requestPostMessageChannel(origin,origin,new Bundle());
    }
    private final CustomTabsCallback bridge=new CustomTabsCallback(){
        @Override public void onRelationshipValidationResult(int relation,Uri site,boolean valid,Bundle extras){
            if(relation!=CustomTabsService.RELATION_USE_AS_ORIGIN || !origin.equals(site))return;
            verified=valid;
            requestChannel();
        }
        @Override public void onNavigationEvent(int event,Bundle extras){
            if(event==NAVIGATION_STARTED){page++;loaded=false;connected=false;}
            if(event==NAVIGATION_FINISHED){loaded=true;requestChannel();}
        }
        @Override public void onMessageChannelReady(Bundle extras){send(page,"fiorino-native-v1");}
        @Override public void onPostMessage(String message,Bundle extras){
            if(verified && loaded && !isFinishing() && !isDestroyed())api.receive(page,message);
        }
    };

    private final CustomTabsServiceConnection connection = new CustomTabsServiceConnection() {
        @Override public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
            if (launched || isFinishing() || isDestroyed()) return;
            client.warmup(0L);
            session=client.newSession(bridge);
            if(session!=null)session.validateRelationship(CustomTabsService.RELATION_USE_AS_ORIGIN,origin,null);
            launch(session);
        }

        @Override public void onServiceDisconnected(ComponentName name) {
            if (!isDestroyed()) launch(null);
        }
    };

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null && state.getBoolean("opened")) {
            finish();
            return;
        }
        api=new NativeApi(this);
        origin=Uri.parse(getString(R.string.site_origin));
        home = origin.buildUpon()
                .appendPath("").appendQueryParameter("android", "1")
                .appendQueryParameter("version", BuildConfig.VERSION_NAME).build();
        if ("return".equals(getIntent().getAction())) home=home.buildUpon().appendQueryParameter("arrival","1").build();

        // Prefer the default browser so the existing Drive session and offline data remain available.
        LinkedHashSet<String> candidates = new LinkedHashSet<>();
        candidates.add("com.android.chrome");
        Intent web = new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.example.com/"))
                .addCategory(Intent.CATEGORY_BROWSABLE);
        for (ResolveInfo info : getPackageManager().queryIntentActivities(web, 0)) {
            candidates.add(info.activityInfo.packageName);
        }
        provider = CustomTabsClient.getPackageName(this, new ArrayList<>(candidates));
        if (provider != null) {
            try {
                bound = CustomTabsClient.bindCustomTabsService(this, provider, connection);
            } catch (SecurityException unavailable) {
                bound = false;
            }
        }
        if (bound) handler.postDelayed(timeout, 4000L);
        else launch(null);
    }

    private void launch(CustomTabsSession session) {
        if (launched || isFinishing() || isDestroyed()) return;
        handler.removeCallbacks(timeout);
        launched = true;
        try {
            if (session != null) {
                new TrustedWebActivityIntentBuilder(home).build(session).launchTrustedWebActivity(this);
            } else {
                CustomTabsIntent tab = new CustomTabsIntent.Builder().build();
                if (provider != null) tab.intent.setPackage(provider);
                tab.launchUrl(this, home);
            }
        } catch (ActivityNotFoundException | SecurityException ex) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, home));
            } catch (ActivityNotFoundException | SecurityException missing) {
                Toast.makeText(this, R.string.no_browser, Toast.LENGTH_LONG).show();
            }
            finish();
        }
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putBoolean("opened", launched);
    }

    @Override protected void onStop() {
        super.onStop();
        stopped = launched;
    }

    @Override protected void onRestart() {
        super.onRestart();
        if (stopped) finish();
    }

    @Override protected void onDestroy() {
        handler.removeCallbacks(timeout);
        if (bound) unbindService(connection);
        if(api!=null)api.close();
        super.onDestroy();
    }
}
