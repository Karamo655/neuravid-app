// NEURAVID — IRIS ULTRA n° 15 : un téléphone qui peine (peu de mémoire, économie d'énergie, chaleur) passe en mode léger.
package com.neuravid.iris

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import android.os.PowerManager

fun useLiteMode(context: Context): Boolean {
    return try {
        val am = context.getSystemService(ActivityManager::class.java)
        val pm = context.getSystemService(PowerManager::class.java)
        val chaud = Build.VERSION.SDK_INT >= 29 && pm.currentThermalStatus >= PowerManager.THERMAL_STATUS_MODERATE
        am.isLowRamDevice || pm.isPowerSaveMode || chaud
    } catch (_: Throwable) {
        false
    }
}
