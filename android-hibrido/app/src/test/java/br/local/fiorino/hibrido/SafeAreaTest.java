package br.local.fiorino.hibrido;

import androidx.core.graphics.Insets;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsCompat.Type;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import static org.junit.Assert.assertEquals;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=33)
public class SafeAreaTest {
    private Insets simulate(Insets camera,Insets nav,int keyboard){
        return SafeArea.bounds(new WindowInsetsCompat.Builder()
            .setInsetsIgnoringVisibility(Type.statusBars(),Insets.of(0,76,0,0))
            .setInsetsIgnoringVisibility(Type.displayCutout(),camera)
            .setInsetsIgnoringVisibility(Type.navigationBars(),nav)
            .setInsets(Type.ime(),Insets.of(0,0,0,keyboard)).build());
    }

    @Test public void centerCutoutAndNavigationButtons(){
        assertEquals(Insets.of(0,112,0,144),simulate(Insets.of(0,112,0,0),Insets.of(0,0,0,144),0));
    }
    @Test public void statusBarAndGestures(){
        assertEquals(Insets.of(0,76,0,48),simulate(Insets.NONE,Insets.of(0,0,0,48),0));
    }
    @Test public void landscapeCutoutAndSideNavigation(){
        assertEquals(Insets.of(96,76,120,0),simulate(Insets.of(96,0,0,0),Insets.of(0,0,120,0),0));
    }
    @Test public void keyboardDoesNotStackWithNavigation(){
        assertEquals(Insets.of(0,76,0,800),simulate(Insets.NONE,Insets.of(0,0,0,144),800));
    }
}
