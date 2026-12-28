package br.local.fiorino.hibrido;

import android.app.*;
import android.content.*;
import android.location.LocationManager;
import android.os.Build;
import com.google.android.gms.location.*;
import com.google.android.gms.tasks.Tasks;
import java.util.*;
import java.util.concurrent.TimeUnit;
import org.json.*;

public final class ClientFence extends BroadcastReceiver {
    private static SharedPreferences prefs(Context c){
        return c.getSharedPreferences("clientFences",0);
    }
    private static PendingIntent target(Context c){
        return PendingIntent.getBroadcast(c,82,new Intent(c,ClientFence.class).setAction("clients"),
                PendingIntent.FLAG_UPDATE_CURRENT|(Build.VERSION.SDK_INT>=31?PendingIntent.FLAG_MUTABLE:0));
    }
    @android.annotation.SuppressLint("MissingPermission")
    static synchronized String update(Context c,JSONObject args,boolean restore)throws Exception{
        SharedPreferences p=prefs(c);
        long start=args.getLong("start");
        JSONArray stops=args.getJSONArray("clients");
        if(start<=0||stops.length()==0){start=0;stops=new JSONArray();}
        boolean sameRoute=start==p.getLong("start",0);
        boolean same=sameRoute&&stops.toString().equals(p.getString("stops","[]"));
        String status=start==0?"idle":!StoreFence.permitted(c)?"permissions":
            !c.getSystemService(LocationManager.class).isLocationEnabled()?"off":"active";
        if(!restore&&same&&status.equals("active")&&p.getBoolean("registered",false))return status;
        boolean remove=p.getBoolean("pending",false)||p.getBoolean("registered",false);
        if(!remove&&start==0&&sameRoute)return status;
        Set<String> notified=sameRoute?new HashSet<>(p.getStringSet("notified",Collections.emptySet())):new HashSet<>();
        // Invalidate old request IDs before unregistering, including on a failed removal.
        p.edit().clear().putBoolean("optedIn",start>0).putLong("start",start).putString("stops",stops.toString())
            .putStringSet("notified",notified).putBoolean("pending",remove).apply();
        if(remove){
            Tasks.await(LocationServices.getGeofencingClient(c).removeGeofences(target(c)),5,TimeUnit.SECONDS);
            p.edit().putBoolean("pending",false).apply();
        }
        if(!status.equals("active"))return status;
        GeofencingRequest.Builder request=new GeofencingRequest.Builder().setInitialTrigger(0);
        SharedPreferences.Editor state=p.edit();
        int count=0;
        for(int i=0;i<stops.length();i++){
            JSONObject stop=stops.getJSONObject(i);
            String name=stop.getString("name");
            if(notified.contains(name))continue;
            String id="client:"+UUID.randomUUID();
            request.addGeofence(new Geofence.Builder().setRequestId(id)
                .setCircularRegion(stop.getDouble("lat"),stop.getDouble("lng"),50f)
                .setExpirationDuration(Geofence.NEVER_EXPIRE)
                .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_ENTER).build());
            state.putString(id,name);
            count++;
        }
        if(count==0)return "done";
        p.edit().putBoolean("pending",true).apply();
        Tasks.await(LocationServices.getGeofencingClient(c).addGeofences(request.build(),target(c)),5,TimeUnit.SECONDS);
        state.putBoolean("registered",true).putBoolean("pending",false).apply();
        return status;
    }
    static synchronized void restore(Context c){
        SharedPreferences p=prefs(c);
        try{
            update(c,new JSONObject().put("start",p.getBoolean("optedIn",false)?p.getLong("start",0):0)
                .put("clients",new JSONArray(p.getString("stops","[]"))),true);
        }catch(Exception ignored){}
    }
    @Override public void onReceive(Context c,Intent intent){
        GeofencingEvent event=GeofencingEvent.fromIntent(intent);
        if(event==null)return;
        PendingResult result=goAsync();
        new Thread(()->{try{handle(c,event);}finally{result.finish();}}).start();
    }
    @android.annotation.SuppressLint("MissingPermission")
    private static synchronized void handle(Context c,GeofencingEvent event){
        SharedPreferences p=prefs(c);
        if(event.hasError()){
            p.edit().putBoolean("registered",false).putBoolean("pending",true).apply();
            return;
        }
        if(!p.getBoolean("registered",false)||event.getGeofenceTransition()!=Geofence.GEOFENCE_TRANSITION_ENTER
                ||event.getTriggeringGeofences()==null||!StoreFence.permitted(c))return;
        Set<String> notified=new HashSet<>(p.getStringSet("notified",Collections.emptySet()));
        for(Geofence fence:event.getTriggeringGeofences()){
            String id=fence.getRequestId();
            if(!id.startsWith("client:"))continue;
            String name=p.getString(id,null);
            if(name==null||!notified.add(name))continue;
            // Test notification only. Never mark a delivery or finish the route here.
            Notification n=new Notification.Builder(c,RouteAlarm.CHANNEL).setSmallIcon(R.drawable.ic_route)
                .setContentTitle("Chegada ao cliente").setContentText(name)
                .setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true).build();
            RouteAlarm.manager(c).notify(id,82,n);
            p.edit().remove(id).putStringSet("notified",new HashSet<>(notified)).apply();
            LocationServices.getGeofencingClient(c).removeGeofences(Collections.singletonList(id));
        }
    }
}
