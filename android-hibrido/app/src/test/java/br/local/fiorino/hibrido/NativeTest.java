package br.local.fiorino.hibrido;

import android.app.AlarmManager;
import android.content.Context;
import androidx.room.Room;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=33)
public class NativeTest {
    private final Context context=RuntimeEnvironment.getApplication();
    private DiaryDb.Piece row(String name,String body){
        DiaryDb.Piece p=new DiaryDb.Piece();p.name=name;p.body=body;return p;
    }
    @Test public void partialPhotoDoesNotReplacePublishedDiary() throws Exception {
        DiaryDb db=Room.inMemoryDatabaseBuilder(context,DiaryDb.class).allowMainThreadQueries().build();
        try {
            JSONObject msg=new JSONObject().put("base",0).put("revision",1).put("name","doc-a").put("count",1);
            JSONObject doc=new JSONObject().put("diary",new JSONObject("{\"current\":{},\"history\":[]}"))
                .put("images",new JSONObject().put("photo",1));
            db.store().put(row("photo","test"));
            db.store().put(row("doc-a",doc.toString()));
            db.commit(msg);
            msg.put("base",1).put("revision",2).put("name","doc-b");
            doc.getJSONObject("images").put("photo",2);
            db.store().put(row("doc-b",doc.toString()));
            assertThrows(org.json.JSONException.class,()->db.commit(msg));
            assertEquals("doc-a",db.store().head().name);
            assertEquals("test",db.store().read("photo",0));
            doc.put("images",new JSONObject());
            db.store().put(row("doc-b",doc.toString()));
            db.commit(msg);
            assertEquals(2,db.store().head().revision);
            assertEquals(0,db.store().count("photo"));
            assertThrows(org.json.JSONException.class,()->db.commit(msg));
        } finally {db.close();}
    }
    @Test public void overduePostsOnceAndClosingDismisses() throws Exception {
        Shadows.shadowOf(RuntimeEnvironment.getApplication()).grantPermissions(android.Manifest.permission.POST_NOTIFICATIONS);
        var notifications=Shadows.shadowOf(RouteAlarm.manager(context));
        JSONObject args=new JSONObject().put("start",System.currentTimeMillis()-172800000L)
            .put("times","00:00").put("enabled",true);
        RouteAlarm.set(context,args);
        assertEquals(1,notifications.size());
        assertNotNull(notifications.getNotification(72).contentIntent);
        assertEquals("Registrar chegada",notifications.getNotification(72).actions[0].title.toString());
        RouteAlarm.manager(context).cancelAll();
        RouteAlarm.set(context,args);
        assertEquals(0,notifications.size());
        context.getSharedPreferences("reminder",0).edit().remove("last").commit();
        RouteAlarm.set(context,args);
        RouteAlarm.set(context,args.put("enabled",false));
        assertEquals(0,notifications.size());
    }
    @Test public void onlyReturnFromOutsideTriggers(){
        var p=context.getSharedPreferences("storeFence",0);
        p.edit().clear().putString("id","route").putBoolean("registered",true).commit();
        int enter=com.google.android.gms.location.Geofence.GEOFENCE_TRANSITION_ENTER;
        int exit=com.google.android.gms.location.Geofence.GEOFENCE_TRANSITION_EXIT;
        assertFalse(StoreFence.returned(p,"route",enter));
        assertFalse(StoreFence.returned(p,"old",exit));
        assertFalse(StoreFence.returned(p,"route",enter));
        assertFalse(StoreFence.returned(p,"route",exit));
        assertTrue(StoreFence.returned(p,"route",enter));
        p.edit().putBoolean("done",true).apply();
        assertFalse(StoreFence.returned(p,"route",enter));
        p.edit().putBoolean("registered",false).putBoolean("done",false).apply();
        assertFalse(StoreFence.returned(p,"route",enter));
    }
    @Test public void noFenceWithoutPermissionsAndClearOnFinish() throws Exception {
        JSONObject args=new JSONObject().put("start",123).put("lat",-23.5).put("lng",-46.6);
        for(int radius:new int[]{50,125,200})
            assertEquals("permissions",StoreFence.update(context,args.put("radius",radius)));
        assertThrows(IllegalArgumentException.class,()->StoreFence.update(context,args.put("radius",49)));
        assertThrows(IllegalArgumentException.class,()->StoreFence.update(context,args.put("radius",201)));
        assertEquals("idle",StoreFence.update(context,new JSONObject().put("start",0)));
        assertEquals("",context.getSharedPreferences("storeFence",0).getString("id",""));
    }
    @Test public void openAndClose() throws Exception {
        AlarmManager alarms=context.getSystemService(AlarmManager.class);
        JSONObject args=new JSONObject().put("start",System.currentTimeMillis()).put("times","12:20,17:50").put("enabled",true);
        RouteAlarm.set(context,args);
        assertNotNull(Shadows.shadowOf(alarms).peekNextScheduledAlarm());
        RouteAlarm.set(context,args.put("start",0));
        assertNull(Shadows.shadowOf(alarms).peekNextScheduledAlarm());
    }
}
