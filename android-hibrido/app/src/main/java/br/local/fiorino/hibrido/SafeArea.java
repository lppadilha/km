package br.local.fiorino.hibrido;

import android.app.Activity;
import android.view.View;
import android.view.Window;
import android.widget.FrameLayout;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

/** Size the actual content viewport, including fixed WebView elements, inside the safe rectangle. */
final class SafeArea {
    private SafeArea() {}

    static Insets bounds(WindowInsetsCompat insets) {
        int permanent = WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout();
        Insets bars = insets.getInsetsIgnoringVisibility(permanent);
        Insets keyboard = insets.getInsets(WindowInsetsCompat.Type.ime());
        return Insets.max(bars, keyboard);
    }

    static void install(Activity activity, View content) {
        Window window = activity.getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        FrameLayout root = new FrameLayout(activity);
        root.setBackgroundColor(0xff101828);
        root.addView(content, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        ViewCompat.setOnApplyWindowInsetsListener(root, (view, insets) -> {
            Insets safe = bounds(insets);
            view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
            // Child bounds already exclude the system UI. Avoid counting it twice in CSS.
            return WindowInsetsCompat.CONSUMED;
        });
        activity.setContentView(root);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, root);
        controller.show(WindowInsetsCompat.Type.systemBars());
        controller.setAppearanceLightStatusBars(false);
        controller.setAppearanceLightNavigationBars(false);
        ViewCompat.requestApplyInsets(root);
    }
}
