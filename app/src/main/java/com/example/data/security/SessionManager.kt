package com.example.data.security

import android.content.Context
import android.content.SharedPreferences

class SessionManager(context: Context) {
    private val prefs: SharedPreferences = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)

    companion object {
        private const val PREF_NAME = "bnr_crm_secure_session"
        private const val KEY_IS_LOGGED_IN = "is_logged_in"
        private const val KEY_USER_ID = "user_id"
        private const val KEY_USER_ROLE = "user_role"
        private const val KEY_LAST_LOGIN = "last_login"
        private const val KEY_REMEMBER_ME = "remember_me"
        private const val KEY_DEFAULT_THEME = "pref_default_theme_is_dark"
    }

    fun saveSession(userId: String, role: String, rememberMe: Boolean = true) {
        prefs.edit()
            .putBoolean(KEY_IS_LOGGED_IN, true)
            .putString(KEY_USER_ID, userId)
            .putString(KEY_USER_ROLE, role)
            .putBoolean(KEY_REMEMBER_ME, rememberMe)
            .putLong(KEY_LAST_LOGIN, System.currentTimeMillis())
            .apply()
    }

    fun getActiveUserId(): String? {
        val isLoggedIn = prefs.getBoolean(KEY_IS_LOGGED_IN, false)
        return if (isLoggedIn) prefs.getString(KEY_USER_ID, null) else null
    }

    fun getActiveRole(): String? {
        return prefs.getString(KEY_USER_ROLE, null)
    }

    fun isRememberMeEnabled(): Boolean {
        return prefs.getBoolean(KEY_REMEMBER_ME, true)
    }

    /**
     * Get independent theme preference for an employee.
     * Default is false (Light Mode) per CRM enterprise specifications.
     */
    fun getThemePreference(userId: String?): Boolean {
        if (userId.isNullOrBlank()) {
            return prefs.getBoolean(KEY_DEFAULT_THEME, false)
        }
        return prefs.getBoolean("pref_theme_$userId", false)
    }

    /**
     * Persist independent theme preference for an employee ID.
     */
    fun setThemePreference(userId: String?, isDark: Boolean) {
        val editor = prefs.edit()
        if (!userId.isNullOrBlank()) {
            editor.putBoolean("pref_theme_$userId", isDark)
        }
        editor.putBoolean(KEY_DEFAULT_THEME, isDark)
        editor.apply()
    }

    fun clearSession() {
        prefs.edit()
            .remove(KEY_IS_LOGGED_IN)
            .remove(KEY_USER_ID)
            .remove(KEY_USER_ROLE)
            .remove(KEY_LAST_LOGIN)
            .apply()
    }
}
