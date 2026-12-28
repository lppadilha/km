package br.local.fiorino.hibrido;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.*;
import android.view.*;
import android.widget.*;
import androidx.activity.ComponentActivity;
import androidx.camera.core.*;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;
import java.io.File;

public final class Capture extends ComponentActivity {
    private ResultReceiver result;
    private boolean sent;
    private boolean camera;
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        result=getIntent().getParcelableExtra("receiver");
        camera="camera".equals(getIntent().getAction());
        if(result==null){finish();return;}
        String permission=camera?Manifest.permission.CAMERA:Manifest.permission.POST_NOTIFICATIONS;
        if((camera || Build.VERSION.SDK_INT>=33) && checkSelfPermission(permission)!=PackageManager.PERMISSION_GRANTED){
            requestPermissions(new String[]{permission},44);
        }else ready();
    }
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] grants){
        super.onRequestPermissionsResult(code,names,grants);
        if(grants.length==0||grants[0]!=PackageManager.PERMISSION_GRANTED)complete(2);
        else ready();
    }
    private void complete(int code){
        if(!sent && result!=null)result.send(code,null);
        sent=true;
        finish();
    }
    @Override public void onDestroy(){
        if(!sent && isFinishing() && result!=null)result.send(0,null);
        super.onDestroy();
    }
    private void ready(){
        if(!camera){
            if("test".equals(getIntent().getAction()))RouteAlarm.post(this,true);
            complete(RouteAlarm.allowed(this)?1:2);
            return;
        }
        LinearLayout layout=new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setBackgroundColor(0xff101828);
        layout.setOnApplyWindowInsetsListener((view,insets)->{
            view.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets;
        });
        TextView title=new TextView(this);
        title.setText(R.string.capture_hint);
        title.setTextColor(0xffffffff);
        title.setGravity(Gravity.CENTER);
        title.setPadding(20,32,20,32);
        layout.addView(title);
        PreviewView view=new PreviewView(this);
        view.setScaleType(PreviewView.ScaleType.FIT_CENTER);
        layout.addView(view,new LinearLayout.LayoutParams(-1,0,1f));
        LinearLayout bar=new LinearLayout(this);
        bar.setPadding(20,24,20,24);
        Button cancel=new Button(this),shoot=new Button(this);
        cancel.setText(android.R.string.cancel);
        cancel.setOnClickListener(v->complete(0));
        shoot.setText(R.string.shoot);
        shoot.setEnabled(false);
        bar.addView(cancel);
        bar.addView(shoot,new LinearLayout.LayoutParams(0,-2,1f));
        layout.addView(bar);
        setContentView(layout);
        var future=ProcessCameraProvider.getInstance(this);
        future.addListener(()->{
            if(isFinishing()||isDestroyed())return;
            try{
                ProcessCameraProvider provider=future.get();
                Preview preview=new Preview.Builder().build();
                preview.setSurfaceProvider(view.getSurfaceProvider());
                ImageCapture capture=new ImageCapture.Builder().setTargetResolution(new android.util.Size(1600,1200))
                    .setJpegQuality(87).build();
                provider.bindToLifecycle(this,CameraSelector.DEFAULT_BACK_CAMERA,preview,capture);
                shoot.setEnabled(true);
                shoot.setOnClickListener(v->{
                    shoot.setEnabled(false);
                    capture.setTargetRotation(view.getDisplay().getRotation());
                    File out=new File(getCacheDir(),getIntent().getStringExtra("name"));
                    capture.takePicture(new ImageCapture.OutputFileOptions.Builder(out).build(),getMainExecutor(),
                        new ImageCapture.OnImageSavedCallback(){
                            @Override public void onImageSaved(ImageCapture.OutputFileResults saved){complete(1);}
                            @Override public void onError(ImageCaptureException e){complete(3);}
                        });
                });
            }catch(Exception unavailable){complete(3);}
        },getMainExecutor());
    }
}
