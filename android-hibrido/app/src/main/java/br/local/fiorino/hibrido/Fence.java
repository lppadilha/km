package br.local.fiorino.hibrido;

import android.app.*;
import android.content.*;
import android.os.Build;
import com.google.android.gms.location.*;
import java.util.UUID;

public final class Fence extends BroadcastReceiver {
    static final String CHANNEL = "retorno";
    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("store", Context.MODE_PRIVATE);
    }
    static String token(Context c) {
        String key = prefs(c).getString("key", null);
        if (key == null) {
            key = UUID.randomUUID().toString();
            prefs(c).edit().putString("key", key).apply();
        }
        return key;
    }
    static PendingIntent events(Context c) {
        return PendingIntent.getBroadcast(c, 0, new Intent(c, Fence.class),
            PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0));
    }
    static NotificationManager manager(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Volta à loja", NotificationManager.IMPORTANCE_HIGH));
        return nm;
    }
    static boolean alerts(Context c) {
        NotificationManager nm = manager(c);
        return nm.areNotificationsEnabled() && nm.getNotificationChannel(CHANNEL).getImportance() != 0;
    }
    @android.annotation.SuppressLint("MissingPermission")
    static void notifyUser(Context c, String title, String body, int id) {
        if (!alerts(c)) return;
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, Main.class)
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP), PendingIntent.FLAG_IMMUTABLE);
        manager(c).notify(id, new Notification.Builder(c, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle(title).setContentText(body).setContentIntent(open)
            .setAutoCancel(true).setTimeoutAfter(3600000L)
            .setVisibility(Notification.VISIBILITY_PRIVATE).build());
    }
    static void stop(Context c) {
        String id = prefs(c).getString("route", null);
        prefs(c).edit().remove("route").remove("outside").apply();
        manager(c).cancel(1);
        if (id != null) LocationServices.getGeofencingClient(c)
            .removeGeofences(java.util.Collections.singletonList(id));
    }
    @Override public void onReceive(Context c, Intent intent) {
        GeofencingEvent event = GeofencingEvent.fromIntent(intent);
        SharedPreferences p = prefs(c);
        String id = p.getString("route", null);
        if (id == null || event == null) return;
        if (event.hasError()) {
            stop(c);
            notifyUser(c, "Cerca indisponível", "Confira a localização e reative a cerca no app.", 1);
            return;
        }
        if (event.getTriggeringGeofences() == null) return;
        for (Geofence f : event.getTriggeringGeofences()) {
            if (!id.equals(f.getRequestId())) continue;
            int transition = event.getGeofenceTransition();
            if (transition == Geofence.GEOFENCE_TRANSITION_EXIT) {
                p.edit().putBoolean("outside", true).apply();
            } else if (transition == Geofence.GEOFENCE_TRANSITION_ENTER && p.getBoolean("outside", false)) {
                p.edit().putBoolean("outside", false).apply();
                notifyUser(c, "Você voltou à loja?", "Toque para conferir a rota e registrar a chegada.", 1);
            }
            return;
        }
    }
}
