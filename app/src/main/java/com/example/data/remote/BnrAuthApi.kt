package com.example.data.remote

import com.example.BuildConfig
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

/** Uses the existing server-owned BNR login, session validation and logout routes. */
class BnrAuthApi(
    private val baseUrl: String = BuildConfig.BNR_API_BASE_URL,
    private val client: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .build()
) {
    init {
        require(baseUrl.startsWith("https://", ignoreCase = true)) {
            "BNR authentication must use HTTPS."
        }
    }

    data class AuthenticatedUser(
        val id: String, val name: String, val role: String,
        val email: String, val phone: String, val mustChangePassword: Boolean
    )
    data class LoginResult(val token: String, val user: AuthenticatedUser)

    fun login(identifier: String, password: String): LoginResult {
        val payload = JSONObject().put("identifier", identifier.trim())
            .put("password", password).put("device", "BNR Android App")
        val response = execute(Request.Builder().url(endpoint("api/auth/login"))
            .post(payload.toString().toRequestBody(JSON)).build())
        val userJson = response.getJSONObject("user")
        val token = response.optString("token")
        if (token.isBlank()) throw IOException("The CRM server did not return a session token.")
        return LoginResult(token, userJson.toAuthenticatedUser(response.optBoolean("mustChangePassword")))
    }

    fun validateSession(token: String): AuthenticatedUser {
        val response = execute(Request.Builder().url(endpoint("api/auth/session"))
            .header("Authorization", "Bearer $token").get().build())
        val user = response.getJSONObject("user")
        return user.toAuthenticatedUser(false).copy(role = response.optString("role").ifBlank { user.optString("role") })
    }

    /** Changes the signed-in employee's password through the existing server-owned route. */
    fun changePassword(token: String, userId: String, currentPassword: String, newPassword: String) {
        require(token.isNotBlank()) { "Your CRM session is missing. Please sign in again." }
        require(userId.isNotBlank()) { "Your employee account could not be identified." }
        require(currentPassword.isNotBlank()) { "Enter your temporary/current password." }
        require(newPassword.length >= 6) { "Permanent password must be at least 6 characters long." }
        val payload = JSONObject()
            .put("userId", userId)
            .put("currentPassword", currentPassword)
            .put("newPassword", newPassword)
        execute(Request.Builder().url(endpoint("api/auth/change-password"))
            .header("Authorization", "Bearer $token")
            .post(payload.toString().toRequestBody(JSON)).build())
    }

    fun logout(token: String) {
        execute(Request.Builder().url(endpoint("api/auth/logout"))
            .header("Authorization", "Bearer $token").post("{}".toRequestBody(JSON)).build())
    }

    private fun execute(request: Request): JSONObject {
        client.newCall(request).execute().use { response ->
            val body = response.body?.string().orEmpty()
            val json = runCatching { JSONObject(body) }.getOrElse { JSONObject() }
            if (!response.isSuccessful || !json.optBoolean("ok")) {
                val message = json.optString("error").ifBlank {
                    when (response.code) {
                        401 -> "Your CRM session has expired. Please sign in again."
                        403 -> "Your CRM account is not permitted to sign in."
                        else -> "CRM server request failed (" + response.code + ")."
                    }
                }
                throw IOException(message)
            }
            return json
        }
    }

    private fun endpoint(path: String): String = baseUrl.trimEnd('/') + "/" + path.trimStart('/')

    private fun JSONObject.toAuthenticatedUser(mustChange: Boolean) = AuthenticatedUser(
        id = optString("id"), name = optString("name"), role = optString("role"),
        email = optString("email"), phone = optString("phone"),
        mustChangePassword = mustChange || optBoolean("mustChangePassword")
    )

    companion object { private val JSON = "application/json; charset=utf-8".toMediaType() }
}