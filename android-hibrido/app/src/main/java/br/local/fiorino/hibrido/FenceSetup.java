package br.local.fiorino.hibrido;

import android.Manifest.permission;
import android.app.*;
import android.content.*;
import android.location.LocationManager;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.widget.*;
import com.google.android.gms.location.*;
import java.util.UUID;

public final class FenceSetup extends Activity {
    private boolean waiting;
    private boolean locating;
    private final com.google.android.gms.tasks.CancellationTokenSource source =
        new com.google.android.gms.tasks.CancellationTokenSource();
    private String action;
    private boolean granted(String name) { return checkSelfPermission(name) == android.content.pm.PackageManager.PERMISSION_GRANTED; }
    private void done(String text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
        finish();
    }
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Uri url = getIntent().getData();
        if (url == null || !"fiorinokm".equals(url.getScheme()) || !"cerca".equals(url.getHost())
                || !Fence.token(this).equals(url.getQueryParameter("key"))) { finish(); return; }
        action = url.getQueryParameter("action");
        if ("stop".equals(action)) {
            Fence.stop(this);
            finish();
            return;
        }
        if (!"locate".equals(action) && !"start".equals(action) && !"test".equals(action)) { finish(); return; }
        TextView text = new TextView(this);
        text.setPadding(48,48,48,48);
        text.setText("locate".equals(action) ? R.string.locating : R.string.checking);
        setContentView(text);
        if (saved != null && saved.getBoolean("waiting")) { waiting = true; return; }
        check();
    }
    @Override protected void onSaveInstanceState(Bundle out) {
        out.putBoolean("waiting", waiting);
        super.onSaveInstanceState(out);
    }
    private void settings(String message, Intent intent) {
        new AlertDialog.Builder(this).setTitle("Aviso de retorno").setMessage(message)
            .setNegativeButton("Agora não", (d,i) -> finish())
            .setOnCancelListener(d -> finish())
            .setPositiveButton("Abrir ajustes", (d,i) -> {
                waiting = true;
                startActivity(intent);
            }).show();
    }
    @Override protected void onResume() {
        super.onResume();
        if (waiting) {
            waiting = false;
            if ("locate".equals(action)) {
                if (!granted(permission.ACCESS_COARSE_LOCATION) || !getSystemService(LocationManager.class).isLocationEnabled()) done("Localização indisponível.");
                else locate();
            } else if (!ready()) done("Aviso inativo. Confira as permissões nas configurações.");
            else check();
        }
    }
    private boolean ready() {
        return Fence.alerts(this) && granted(permission.ACCESS_FINE_LOCATION)
            && (Build.VERSION.SDK_INT < 29 || granted(permission.ACCESS_BACKGROUND_LOCATION))
            && getSystemService(LocationManager.class).isLocationEnabled();
    }
    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code,names,results);
        if (code == 4) {
            if (granted(permission.ACCESS_COARSE_LOCATION)) locate();
            else if (shouldShowRequestPermissionRationale(permission.ACCESS_COARSE_LOCATION))
                done("Permita a localização ao tocar em Minha posição.");
            else settings("O Android bloqueou novos pedidos. Em Permissões, escolha Localização e permita durante o uso.",
                new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:"+getPackageName())));
            return;
        }
        if (results.length == 0 || results[0] != 0) {
            settings("Ative notificações e localização precisa em Permissões → Localização → Permitir o tempo todo. A cerca usa a localização em segundo plano durante a rota.",
                new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:"+getPackageName())));
        } else check();
    }
    @android.annotation.SuppressLint("MissingPermission")
    private void check() {
        if ("locate".equals(action)) { locate(); return; }
        if (Build.VERSION.SDK_INT >= 33 && !granted(permission.POST_NOTIFICATIONS)) {
            requestPermissions(new String[]{permission.POST_NOTIFICATIONS},1);
        } else if (!Fence.alerts(this)) {
            settings("Ative as notificações de volta à loja.", new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));
        } else if (!granted(permission.ACCESS_FINE_LOCATION)) {
            requestPermissions(new String[]{permission.ACCESS_FINE_LOCATION,permission.ACCESS_COARSE_LOCATION},2);
        } else if (Build.VERSION.SDK_INT == 29 && !granted(permission.ACCESS_BACKGROUND_LOCATION)) {
            requestPermissions(new String[]{permission.ACCESS_BACKGROUND_LOCATION},3);
        } else if (Build.VERSION.SDK_INT >= 30 && !granted(permission.ACCESS_BACKGROUND_LOCATION)) {
            settings("Para avisar com a tela bloqueada durante a rota, escolha Permissões → Localização → Permitir o tempo todo. Mantenha a localização precisa ativada. O diário não salva seu trajeto.",
                new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())));
        } else if (!getSystemService(LocationManager.class).isLocationEnabled()) {
            settings("Ative a localização do celular.", new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS));
        } else if ("test".equals(action)) {
            Fence.notifyUser(this,"Avisos da loja ativados","Teste de notificação do Diário da Fiorino.",2);
            finish();
        } else register();
    }
    @Override protected void onDestroy() {
        source.cancel();
        super.onDestroy();
    }

    @android.annotation.SuppressLint("MissingPermission")
    private void locate() {
        if (!granted(permission.ACCESS_COARSE_LOCATION)) {
            requestPermissions(new String[]{permission.ACCESS_FINE_LOCATION, permission.ACCESS_COARSE_LOCATION},4);
            return;
        }
        if (!getSystemService(LocationManager.class).isLocationEnabled()) {
            settings("Ative a localização do celular.",new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS));
            return;
        }
        if (locating) return;
        locating = true;
        CurrentLocationRequest request = new CurrentLocationRequest.Builder()
            .setPriority(Priority.PRIORITY_HIGH_ACCURACY).setDurationMillis(25000)
            .setMaxUpdateAgeMillis(15000).build();
        LocationServices.getFusedLocationProviderClient(this).getCurrentLocation(request,source.getToken())
            .addOnCompleteListener(task -> {
                if (isDestroyed() || isFinishing()) return;
                android.location.Location point = task.isSuccessful() ? task.getResult() : null;
                if (point == null) {
                    done("Sem sinal de localização. Tente novamente em local aberto.");
                    return;
                }
                String value = point.getLatitude()+","+point.getLongitude()+","+point.getAccuracy();
                startActivity(new Intent(this, Main.class)
                    .putExtra("shortcut","1".equals(getIntent().getData().getQueryParameter("shortcut")))
                    .putExtra("locationKey",Fence.token(this)).putExtra("position",value)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP));
                finish();
            });
    }

    @android.annotation.SuppressLint("MissingPermission")
    private void register() {
        Uri url = getIntent().getData();
        String id = UUID.randomUUID().toString();
        Geofence fence;
        try {
            double lat = Double.parseDouble(url.getQueryParameter("lat"));
            double lng = Double.parseDouble(url.getQueryParameter("lng"));
            int radius = Integer.parseInt(url.getQueryParameter("radius"));
            if (!(Math.abs(lat)<=90 && Math.abs(lng)<=180 && radius>=100 && radius<=500)) throw new IllegalArgumentException();
            fence = new Geofence.Builder().setRequestId(id).setCircularRegion(lat,lng,radius)
                .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_ENTER | Geofence.GEOFENCE_TRANSITION_EXIT)
                .setExpirationDuration(24L*3600000).build();
        } catch (RuntimeException invalid) { done("Confira o ponto da loja."); return; }
        Fence.stop(this);
        Fence.prefs(this).edit().putString("route",id).apply();
        GeofencingRequest request = new GeofencingRequest.Builder().addGeofence(fence)
            .setInitialTrigger(GeofencingRequest.INITIAL_TRIGGER_EXIT).build();
        LocationServices.getGeofencingClient(this).addGeofences(request,Fence.events(this))
            .addOnSuccessListener(v -> done("Cerca da loja ativa nesta rota."))
            .addOnFailureListener(e -> {
                if (id.equals(Fence.prefs(this).getString("route",null))) Fence.stop(this);
                done("Cerca inativa. Confira a localização e o Google Play Services.");
            });
    }
}
