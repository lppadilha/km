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

    private final CustomTabsServiceConnection connection = new CustomTabsServiceConnection() {
        @Override public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
            if (launched || isFinishing() || isDestroyed()) return;
            client.warmup(0L);
            launch(client.newSession(null));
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
        String key = Fence.token(this);
        String fragment = "fence=" + key;
        if (key.equals(getIntent().getStringExtra("locationKey"))) {
            String position = getIntent().getStringExtra("position");
            if (position != null) fragment += "&position=" + Uri.encode(position);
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
