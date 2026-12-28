package br.local.fiorino.hibrido;

import android.app.*;
import android.content.*;
import java.util.Calendar;
import org.json.*;

public final class RouteAlarm extends BroadcastReceiver {
    static final String CHANNEL="open-routes";
    static NotificationManager manager(Context c){
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL,"Rota em andamento",NotificationManager.IMPORTANCE_HIGH));
        return nm;
    }
    static boolean allowed(Context c){
        NotificationManager nm=manager(c);
        return nm.areNotificationsEnabled() && nm.getNotificationChannel(CHANNEL).getImportance()!=0;
    }
    private static SharedPreferences prefs(Context c){return c.getSharedPreferences("reminder",0);}
    static synchronized void set(Context c,JSONObject args) throws JSONException {
        long start=args.getLong("start");
        String times=args.getString("times");
        if(!times.matches("[0-2][0-9]:[0-5][0-9](,[0-2][0-9]:[0-5][0-9])?"))throw new JSONException("time");
        SharedPreferences p=prefs(c);
        if(start!=p.getLong("start",0)||!args.getBoolean("enabled")) manager(c).cancel(72);
        p.edit().putLong("start",start).putString("times",times).putBoolean("enabled",args.getBoolean("enabled")).apply();
        schedule(c);
    }
    private static synchronized void schedule(Context c){
        SharedPreferences p=prefs(c);
        AlarmManager alarms=c.getSystemService(AlarmManager.class);
        PendingIntent op=PendingIntent.getBroadcast(c,72,new Intent(c,RouteAlarm.class).setAction("route"),
            PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        alarms.cancel(op);
        long start=p.getLong("start",0);
        if(start<=0 || !p.getBoolean("enabled",false))return;
        long now=System.currentTimeMillis(),next=Long.MAX_VALUE,latest=0;
        for(String time:p.getString("times","12:20").split(",")){
            Calendar at=Calendar.getInstance();
            at.set(Calendar.HOUR_OF_DAY,Integer.parseInt(time.substring(0,2)));
            at.set(Calendar.MINUTE,Integer.parseInt(time.substring(3)));
            at.set(Calendar.SECOND,0);
            at.set(Calendar.MILLISECOND,0);
            if(at.getTimeInMillis()<=now){
                latest=Math.max(latest,at.getTimeInMillis());
                at.add(Calendar.DATE,1);
            }
            next=Math.min(next,at.getTimeInMillis());
        }
        if(latest>start && latest>p.getLong("last",0) && allowed(c)){
            post(c,false);
            p.edit().putLong("last",latest).apply();
        }
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,op);
    }
    @android.annotation.SuppressLint("MissingPermission")
    static void post(Context c,boolean test){post(c,test,false);}
    @android.annotation.SuppressLint("MissingPermission")
    static void post(Context c,boolean test,boolean store){
        if(!allowed(c))return;
        Intent intent=new Intent(c,Main.class).setAction(test?"test":"return")
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent open=PendingIntent.getActivity(c,test?73:72,intent,PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder n=new Notification.Builder(c,CHANNEL).setSmallIcon(R.drawable.ic_route)
                .setContentTitle(test?"Teste de notificação":"Rota ainda aberta")
                .setContentText(test?"Os avisos do Diário da Fiorino estão ativos.":"Já voltou à loja? Registre a chegada.")
                .setAutoCancel(true).setContentIntent(open).setVisibility(Notification.VISIBILITY_PRIVATE);
        if(!test)n.addAction(new Notification.Action.Builder(null,"Registrar chegada",open).build());
        manager(c).notify(store?81:test?73:72,n.build());
    }
    @Override public void onReceive(Context context,Intent intent){
        schedule(context);
        if(Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())||Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction()))
        {
            PendingResult result=goAsync();
            new Thread(()->{try{StoreFence.restore(context);ClientFence.restore(context);}finally{result.finish();}}).start();
        }
    }
}
