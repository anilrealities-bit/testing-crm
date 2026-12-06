package com.example.data.security

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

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
        private const val KEY_SERVER_TOKEN = "server_session_token_encrypted"
        private const val KEYSTORE_ALIAS = "bnr_android_server_session_v1"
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

    /** Encrypts the bearer token with an Android Keystore AES-GCM key before persistence. */
    fun saveServerToken(token: String) {
        require(token.isNotBlank()) { "Session token cannot be blank." }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val encrypted = cipher.doFinal(token.toByteArray(Charsets.UTF_8))
        val packed = cipher.iv + encrypted
        prefs.edit().putString(KEY_SERVER_TOKEN, Base64.encodeToString(packed, Base64.NO_WRAP)).apply()
    }

    /** Returns null if no token exists or its Keystore key is unavailable. */
    fun getServerToken(): String? {
        val packedValue = prefs.getString(KEY_SERVER_TOKEN, null) ?: return null
        return runCatching {
            val packed = Base64.decode(packedValue, Base64.NO_WRAP)
            require(packed.size > 12) { "Invalid encrypted session token." }
            val iv = packed.copyOfRange(0, 12)
            val encrypted = packed.copyOfRange(12, packed.size)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(128, iv))
            String(cipher.doFinal(encrypted), Charsets.UTF_8)
        }.getOrNull()?.takeIf { it.isNotBlank() }
    }

    private fun getOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (keyStore.getKey(KEYSTORE_ALIAS, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(KeyGenParameterSpec.Builder(
            KEYSTORE_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        ).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setRandomizedEncryptionRequired(true)
            .build())
        return generator.generateKey()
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
            .remove(KEY_SERVER_TOKEN)
            .apply()
    }
}
