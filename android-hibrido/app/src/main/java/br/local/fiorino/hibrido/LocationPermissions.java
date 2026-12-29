package br.local.fiorino.hibrido;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.ResultReceiver;
import android.location.LocationManager;
import com.google.android.gms.location.CurrentLocationRequest;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;
import com.google.android.gms.tasks.CancellationTokenSource;
import android.provider.Settings;
import android.widget.Toast;

/** Runs above either the verified browser activity or the standalone test WebView. */
public final class LocationPermissions extends Activity {
    private static final int NOTIFY=12,FINE=13,BACKGROUND=14;
    private static final int ORIGIN=15;
    private ResultReceiver origin;
    private final CancellationTokenSource cancel=new CancellationTokenSource();

    @Override protected void onCreate(Bundle saved){
        super.onCreate(saved);
        origin=getIntent().getParcelableExtra("originReceiver");
        if(origin!=null){
            android.widget.TextView status=new android.widget.TextView(this);
            status.setText("Buscando sua localização…");
            status.setGravity(android.view.Gravity.CENTER);
            setContentView(status);
            if(granted(Manifest.permission.ACCESS_COARSE_LOCATION))locate();
            else requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION,Manifest.permission.ACCESS_FINE_LOCATION},ORIGIN);
            return;
        }
        permissions();
    }
    private void complete(int code,Bundle data){
        if(origin==null)return;
        origin.send(code,data);
        origin=null;
        finish();
    }
    private void locate(){
        if(!granted(Manifest.permission.ACCESS_COARSE_LOCATION)){complete(2,null);return;}
        if(!getSystemService(LocationManager.class).isLocationEnabled()){complete(3,null);return;}
        CurrentLocationRequest request=new CurrentLocationRequest.Builder()
            .setPriority(Priority.PRIORITY_HIGH_ACCURACY).setMaxUpdateAgeMillis(0).setDurationMillis(15000).build();
        try{
            LocationServices.getFusedLocationProviderClient(this).getCurrentLocation(request,cancel.getToken())
                .addOnCompleteListener(task->{
                    if(!task.isSuccessful()||task.getResult()==null){complete(0,null);return;}
                    Bundle data=new Bundle();
                    data.putDouble("lat",task.getResult().getLatitude());
                    data.putDouble("lng",task.getResult().getLongitude());
                    complete(1,data);
                });
        }catch(SecurityException e){complete(2,null);}
    }
    @Override protected void onDestroy(){
        if(origin!=null&&isFinishing())origin.send(4,null);
        origin=null;
        cancel.cancel();
        super.onDestroy();
    }
    private boolean granted(String permission){
        return checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED;
    }
    private void permissions(){
        if(Build.VERSION.SDK_INT>=33&&!granted(Manifest.permission.POST_NOTIFICATIONS)){
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},NOTIFY);
        }else if(!granted(Manifest.permission.ACCESS_FINE_LOCATION)){
            requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION,Manifest.permission.ACCESS_FINE_LOCATION},FINE);
        }else if(Build.VERSION.SDK_INT>=29&&!granted(Manifest.permission.ACCESS_BACKGROUND_LOCATION)){
            new AlertDialog.Builder(this).setTitle("Avisar na volta à loja")
                .setMessage("Para detectar a volta com a tela apagada, escolha Permissões → Localização → Permitir o tempo todo. Mantenha a localização precisa. A cerca só é usada durante uma rota aberta.")
                .setOnCancelListener(d->finish()).setNegativeButton("Agora não",(d,w)->finish()).setPositiveButton("Continuar",(d,w)->{
                    if(Build.VERSION.SDK_INT==29)requestPermissions(new String[]{Manifest.permission.ACCESS_BACKGROUND_LOCATION},BACKGROUND);
                    else settings();
                }).show();
        }else if(!RouteAlarm.allowed(this))settings();
        else{
            Toast.makeText(this,"Permissões concedidas",Toast.LENGTH_SHORT).show();
            finish();
        }
    }
    private void settings(){
        startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())));
        finish();
    }
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] grants){
        super.onRequestPermissionsResult(code,names,grants);
        if(code==ORIGIN){locate();return;}
        if(code!=NOTIFY&&code!=FINE&&code!=BACKGROUND)return;
        if(grants.length==0){finish();return;}
        if((code==FINE&&!granted(Manifest.permission.ACCESS_FINE_LOCATION))||grants[0]!=PackageManager.PERMISSION_GRANTED){
            new AlertDialog.Builder(this).setMessage("Para receber o aviso, permita notificações e localização precisa o tempo todo nas configurações do aplicativo.")
                .setOnCancelListener(d->finish()).setNegativeButton("Agora não",(d,w)->finish()).setPositiveButton("Abrir configurações",(d,w)->settings()).show();
        }else permissions();
    }
}
