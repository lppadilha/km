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
    private CustomTabsSession session;
    private boolean verified, loaded, connected;
    private void requestChannel() {
        if (session != null && verified && loaded && !connected) {
            connected = session.requestPostMessageChannel(origin, origin, new Bundle());
        }
    }
    private void openLocator(boolean shortcut) {
        Uri.Builder data = new Uri.Builder().scheme("fiorinokm").authority("cerca")
                .appendQueryParameter("action","locate").appendQueryParameter("key",Fence.token(this));
        if (shortcut) data.appendQueryParameter("shortcut","1");
        startActivity(new Intent(this, FenceSetup.class).setData(data.build()));
    }
    private final CustomTabsCallback bridge = new CustomTabsCallback() {
        @Override public void onRelationshipValidationResult(int relation, Uri site, boolean valid, Bundle extras) {
            if (relation != CustomTabsService.RELATION_USE_AS_ORIGIN || !origin.equals(site)) return;
            verified = valid;
            requestChannel();
        }
        @Override public void onNavigationEvent(int event, Bundle extras) {
            if (event == NAVIGATION_STARTED) { loaded = false; connected = false; }
            if (event == NAVIGATION_FINISHED) { loaded = true; requestChannel(); }
        }
        @Override public void onMessageChannelReady(Bundle extras) {
            if (verified && session != null) session.postMessage("fiorino-ready", null);
        }
        @Override public void onPostMessage(String message, Bundle extras) {
            if (!verified || !loaded || isFinishing() || isDestroyed()) return;
            if (("locate:" + Fence.token(Main.this)).equals(message)) {
                session.postMessage("locating", null);
                openLocator(false);
            }
        }
    };

    private final CustomTabsServiceConnection connection = new CustomTabsServiceConnection() {
        @Override public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
            if (launched || isFinishing() || isDestroyed()) return;
            client.warmup(0L);
            session = client.newSession(bridge);
            if (session != null) session.validateRelationship(CustomTabsService.RELATION_USE_AS_ORIGIN, origin, null);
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
        if ("br.local.fiorino.hibrido.LOCATE".equals(getIntent().getAction())) {
            new android.app.AlertDialog.Builder(this).setTitle("Localizar loja")
                .setMessage("Usar sua posição atual para abrir o mapa da loja?")
                .setPositiveButton("Usar posição", (d,i) -> { openLocator(true); finish(); })
                .setNegativeButton("Cancelar", (d,i) -> finish()).setOnCancelListener(d -> finish()).show();
            return;
        }
        origin = Uri.parse(getString(R.string.site_origin));
        String key = Fence.token(this);
        String fragment = "fence=" + key;
        if (key.equals(getIntent().getStringExtra("locationKey"))) {
            String position = getIntent().getStringExtra("position");
            if (position != null) fragment += "&position=" + position;
            if (getIntent().getBooleanExtra("shortcut",false)) fragment += "&shortcut=1";
        }
        home = Uri.parse(getString(R.string.site_origin)).buildUpon()
                .appendPath("").appendQueryParameter("android", "1")
                .appendQueryParameter("version", BuildConfig.VERSION_NAME).fragment(fragment).build();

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
        super.onDestroy();
    }
}
