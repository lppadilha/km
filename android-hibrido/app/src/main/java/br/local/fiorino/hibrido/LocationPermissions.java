package br.local.fiorino.hibrido;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.widget.Toast;

/** Runs above either the verified browser activity or the standalone test WebView. */
public final class LocationPermissions extends Activity {
    private static final int NOTIFY=12,FINE=13,BACKGROUND=14;

    @Override protected void onCreate(Bundle saved){
        super.onCreate(saved);
        permissions();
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
        if(code!=NOTIFY&&code!=FINE&&code!=BACKGROUND)return;
        if(grants.length==0){finish();return;}
        if((code==FINE&&!granted(Manifest.permission.ACCESS_FINE_LOCATION))||grants[0]!=PackageManager.PERMISSION_GRANTED){
            new AlertDialog.Builder(this).setMessage("Para receber o aviso, permita notificações e localização precisa o tempo todo nas configurações do aplicativo.")
                .setOnCancelListener(d->finish()).setNegativeButton("Agora não",(d,w)->finish()).setPositiveButton("Abrir configurações",(d,w)->settings()).show();
        }else permissions();
    }
}
