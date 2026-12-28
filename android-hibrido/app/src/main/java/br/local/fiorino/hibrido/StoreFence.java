package br.local.fiorino.hibrido;

import android.app.PendingIntent;
import android.content.*;
import android.location.LocationManager;
import android.os.Build;
import com.google.android.gms.location.*;
import com.google.android.gms.tasks.Tasks;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

public final class StoreFence extends BroadcastReceiver {
    private static SharedPreferences prefs(Context c){return c.getSharedPreferences("storeFence",0);}
    private static PendingIntent target(Context c){
        return PendingIntent.getBroadcast(c,81,new Intent(c,StoreFence.class).setAction("store"),
            PendingIntent.FLAG_UPDATE_CURRENT|(Build.VERSION.SDK_INT>=31?PendingIntent.FLAG_MUTABLE:0));
    }
    static boolean permitted(Context c){
        return c.checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION)==android.content.pm.PackageManager.PERMISSION_GRANTED &&
            (Build.VERSION.SDK_INT<29 || c.checkSelfPermission(android.Manifest.permission.ACCESS_BACKGROUND_LOCATION)==android.content.pm.PackageManager.PERMISSION_GRANTED)
            && RouteAlarm.allowed(c);
    }
    @android.annotation.SuppressLint("MissingPermission")
    static synchronized String update(Context c,JSONObject args)throws Exception{
        SharedPreferences p=prefs(c);
        long start=args.getLong("start");
        String id="";
        double lat=0,lng=0;
        int radius=args.optInt("radius",150);
        if(radius<50||radius>200)throw new IllegalArgumentException("radius");
        radius=Math.round(radius/50f)*50;
        if(start>0){
            lat=args.getDouble("lat"); lng=args.getDouble("lng");
            if(!(Math.abs(lat)<=90 && Math.abs(lng)<=180))throw new IllegalArgumentException();
            id=start+":"+lat+":"+lng+":"+radius;
        }
        boolean same=id.equals(p.getString("id",""));
        boolean previous=p.getBoolean("registered",false)||p.getBoolean("pending",false);
        if(!same){
            p.edit().clear().putBoolean("optedIn",start>0).putString("id",id).putString("args",start>0?args.toString():"{}").apply();
            RouteAlarm.manager(c).cancel(81);
        }
        boolean registered=p.getBoolean("registered",false);
        String status=start<=0?"idle":p.getBoolean("done",false)?"done":!permitted(c)?"permissions":
            !c.getSystemService(LocationManager.class).isLocationEnabled()?"off":"active";
        if(same && registered && status.equals("active"))return status;
        if(previous){
            p.edit().putBoolean("registered",false).putBoolean("pending",true).apply();
            Tasks.await(LocationServices.getGeofencingClient(c).removeGeofences(target(c)),5,TimeUnit.SECONDS);
            p.edit().putBoolean("pending",false).apply();
        }
        if(!status.equals("active"))return status;
        Geofence fence=new Geofence.Builder().setRequestId(id).setCircularRegion(lat,lng,radius)
            .setExpirationDuration(Geofence.NEVER_EXPIRE)
            .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_EXIT|Geofence.GEOFENCE_TRANSITION_ENTER).build();
        GeofencingRequest request=new GeofencingRequest.Builder().setInitialTrigger(GeofencingRequest.INITIAL_TRIGGER_EXIT)
            .addGeofence(fence).build();
        p.edit().putBoolean("pending",true).apply();
        Tasks.await(LocationServices.getGeofencingClient(c).addGeofences(request,target(c)),5,TimeUnit.SECONDS);
        p.edit().putBoolean("registered",true).putBoolean("pending",false).apply();
        return status;
    }
    static synchronized void restore(Context c){
        SharedPreferences p=prefs(c);
        if(!p.getBoolean("optedIn",false)){
            try{update(c,new JSONObject().put("start",0));}catch(Exception ignored){}
            return;
        }
        if(p.getString("id","").isEmpty())return;
        p.edit().putBoolean("registered",false).apply();
        try{update(c,new JSONObject(p.getString("args","{}")));}catch(Exception ignored){}
    }
    @Override public void onReceive(Context c,Intent intent){
        PendingResult pending=goAsync();
        new Thread(()->{try{handle(c,intent);}finally{pending.finish();}}).start();
    }
    static boolean returned(SharedPreferences p,String id,int transition){
        if(!p.getBoolean("registered",false)||!id.equals(p.getString("id",""))||p.getBoolean("done",false))return false;
        if(transition==Geofence.GEOFENCE_TRANSITION_EXIT)p.edit().putBoolean("left",true).apply();
        return transition==Geofence.GEOFENCE_TRANSITION_ENTER&&p.getBoolean("left",false);
    }
    static synchronized void handle(Context c,Intent intent){
        GeofencingEvent event=GeofencingEvent.fromIntent(intent);
        SharedPreferences p=prefs(c);
        if(event==null)return;
        if(event.hasError()){p.edit().putBoolean("registered",false).apply();return;}
        if(!p.getBoolean("registered",false)||event.getTriggeringGeofences()==null)return;
        for(Geofence f:event.getTriggeringGeofences()){
            if(returned(p,f.getRequestId(),event.getGeofenceTransition())&&permitted(c)){
                RouteAlarm.post(c,false,true);
                p.edit().putBoolean("done",true).apply();
                try{update(c,new JSONObject(p.getString("args","{}")));}catch(Exception ignored){}
            }
        }
    }
}
