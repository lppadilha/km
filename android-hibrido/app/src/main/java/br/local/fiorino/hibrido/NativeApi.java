package br.local.fiorino.hibrido;

import android.content.*;
import android.os.*;
import android.util.Base64;
import org.json.*;
import java.io.*;
import java.util.UUID;
import java.util.concurrent.*;

final class NativeApi {
    private final Main main;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private static final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final File photo;
    private boolean busy;
    private long lastPulse;
    NativeApi(Main main){
        this.main=main;
        photo=new File(main.getCacheDir(),"panel-"+UUID.randomUUID()+".jpg");
    }
    private void answer(int page,int id,Object value,String error){
        try{
            String text=new JSONObject().put("id",id).put("value",value).put("error",error).toString();
            handler.post(()->main.send(page,text));
        }catch(JSONException ignored){}
    }
    void receive(int page,String raw){
        try{
            JSONObject msg=new JSONObject(raw);
            int id=msg.getInt("id");
            String op=msg.getString("op");
            if(op.equals("routeOrigin")){
                if(busy){answer(page,id,null,"busy");return;}
                busy=true;
                ResultReceiver receiver=new ResultReceiver(handler){
                    @Override protected void onReceiveResult(int code,Bundle extras){
                        busy=false;
                        if(code==1&&extras!=null){
                            try{
                                answer(page,id,new JSONObject().put("latitude",extras.getDouble("lat"))
                                    .put("longitude",extras.getDouble("lng")),null);
                                return;
                            }catch(JSONException ignored){}
                        }
                        answer(page,id,null,code==2?"denied":code==3?"gpsOff":code==4?"cancel":"unavailable");
                    }
                };
                try{
                    main.startActivity(new Intent(main,LocationPermissions.class)
                        .putExtra("originReceiver",receiver));
                }catch(RuntimeException e){busy=false;answer(page,id,null,"open");}
                return;
            }
            if(op.equals("locationSettings")){
                try{
                    main.startActivity(new Intent(main,LocationPermissions.class));
                    answer(page,id,true,null);
                }catch(RuntimeException e){answer(page,id,null,"open");}
                return;
            }
            if(op.equals("tick")){
                long now=SystemClock.elapsedRealtime();
                if(now-lastPulse>=45 && android.provider.Settings.System.getInt(main.getContentResolver(),
                    android.provider.Settings.System.HAPTIC_FEEDBACK_ENABLED,1)==1){
                    lastPulse=now;
                    main.getSystemService(Vibrator.class).vibrate(VibrationEffect.createOneShot(12,VibrationEffect.DEFAULT_AMPLITUDE));
                }
                return;
            }
            if(op.equals("camera")||op.equals("test")||op.equals("authorize")){
                if(busy){answer(page,id,null,"busy");return;}
                busy=true;
                ResultReceiver receiver=new ResultReceiver(handler){
                    @Override protected void onReceiveResult(int code,Bundle extras){
                        busy=false;
                        if(code==1)answer(page,id,op.equals("camera")?photo.length():1,null);
                        else answer(page,id,null,code==0?"cancel":code==2?"denied":"capture");
                    }
                };
                try{
                    main.startActivity(new Intent(main,Capture.class).setAction(op)
                        .putExtra("receiver",receiver).putExtra("name",photo.getName()));
                }catch(RuntimeException e){busy=false;answer(page,id,null,"open");}
                return;
            }
            worker.execute(()->{
                try{answer(page,id,execute(op,msg),null);}
                catch(Exception e){answer(page,id,null,"conflict".equals(e.getMessage())?"conflict":"storage");}
            });
        }catch(JSONException ignored){}
    }
    private Object execute(String op,JSONObject m)throws Exception{
        if(op.equals("clientFences"))return ClientFence.update(main,m,false);
        if(op.equals("fence"))return StoreFence.update(main,m);
        if(op.equals("alarm")){
            RouteAlarm.set(main,m);
            return RouteAlarm.allowed(main);
        }
        if(op.equals("photo")){
            try(RandomAccessFile f=new RandomAccessFile(photo,"r")){
                f.seek(m.getLong("offset"));
                byte[] block=new byte[49152];
                int len=f.read(block);
                return Base64.encodeToString(block,0,len,Base64.NO_WRAP);
            }
        }
        if(op.equals("discard"))return photo.delete();
        DiaryDb db=DiaryDb.open(main);
        DiaryDb.Store store=db.store();
        String name=m.optString("name");
        switch(op){
            case "head":
                DiaryDb.Head head=store.head();
                JSONObject info=new JSONObject().put("allowed",RouteAlarm.allowed(main));
                if(head!=null)info.put("revision",head.revision).put("name",head.name).put("count",head.count);
                return info;
            case "has":return store.count(name)==m.getInt("count");
            case "read":return store.read(name,m.getInt("part"));
            case "put":
                DiaryDb.Piece piece=new DiaryDb.Piece();
                piece.name=name;
                piece.part=m.getInt("part");
                piece.body=m.getString("body");
                if(piece.body.length()>80000||piece.part<0)throw new JSONException("size");
                store.put(piece);
                return true;
            case "commit":db.commit(m);return true;
            default:throw new JSONException("command");
        }
    }
    void close(){worker.execute(()->photo.delete());}
}
