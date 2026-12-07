package com.example

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.example.data.model.PropertyCategory
import com.example.data.model.UserRole
import com.example.data.repository.CrmRepository
import com.example.data.remote.BnrAuthApi
import com.example.data.security.SecurityUtils
import com.example.data.security.SessionManager
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class ExampleRobolectricTest {

  @Test
  fun `read string from context`() {
    val context = ApplicationProvider.getApplicationContext<Context>()
    val appName = context.getString(R.string.app_name)
    assertEquals("Bombay Nest Realities", appName)
  }

  @Test
  fun `test cryptographic password hashing and verification`() {
    val salt = SecurityUtils.generateSalt()
    assertTrue(salt.length >= 32)

    val password = "StrongPassword@2026"
    val hash = SecurityUtils.hashPassword(password, salt)
    assertNotEquals(password, hash)

    assertTrue(SecurityUtils.verifyPassword(password, salt, hash))
    assertFalse(SecurityUtils.verifyPassword("WrongPassword", salt, hash))
  }

  @Test
  fun `test persistent session manager lifecycle`() {
    val context = ApplicationProvider.getApplicationContext<Context>()
    val sessionManager = SessionManager(context)

    sessionManager.clearSession()
    assertNull(sessionManager.getActiveUserId())

    sessionManager.saveSession("BNR-ADM-001", "ADMIN", rememberMe = true)
    assertEquals("BNR-ADM-001", sessionManager.getActiveUserId())
    assertEquals("ADMIN", sessionManager.getActiveRole())
    assertTrue(sessionManager.isRememberMeEnabled())

    sessionManager.clearSession()
    assertNull(sessionManager.getActiveUserId())
  }

  @Test
  fun `server authentication API parses employee identity and rejects invalid credentials`() {
    val successClient = OkHttpClient.Builder().addInterceptor { chain ->
      val payload = """
        {
          "ok": true,
          "token": "test-server-session-token",
          "user": {
            "id": "BNR-MGR-007",
            "name": "Test Manager",
            "role": "MANAGER",
            "email": "manager@example.test",
            "phone": "+910000000000"
          }
        }
      """.trimIndent()
      Response.Builder()
        .request(chain.request())
        .protocol(Protocol.HTTP_1_1)
        .code(200)
        .message("OK")
        .body(payload.toResponseBody("application/json".toMediaType()))
        .build()
    }.build()

    val login = BnrAuthApi("https://unit.test/", successClient)
      .login("manager@example.test", "server-controlled-password")

    assertEquals("test-server-session-token", login.token)
    assertEquals("BNR-MGR-007", login.user.id)
    assertEquals("Test Manager", login.user.name)
    assertEquals("MANAGER", login.user.role)
    assertEquals("manager@example.test", login.user.email)
    assertFalse(login.user.mustChangePassword)

    val rejectedClient = OkHttpClient.Builder().addInterceptor { chain ->
      Response.Builder()
        .request(chain.request())
        .protocol(Protocol.HTTP_1_1)
        .code(401)
        .message("Unauthorized")
        .body("""{"ok":false,"error":"Invalid credentials"}"""
          .toResponseBody("application/json".toMediaType()))
        .build()
    }.build()

    val rejected = runCatching {
      BnrAuthApi("https://unit.test/", rejectedClient)
        .login("BNR-ADM-001", "obsolete-local-demo-password")
    }
    assertTrue("Server rejection must fail authentication", rejected.isFailure)
    assertEquals("Invalid credentials", rejected.exceptionOrNull()?.message)
  }

  @Test
  fun `first login password change uses authenticated server endpoint`() {
    var capturedRequest: okhttp3.Request? = null
    val client = OkHttpClient.Builder().addInterceptor { chain ->
      capturedRequest = chain.request()
      Response.Builder()
        .request(chain.request())
        .protocol(Protocol.HTTP_1_1)
        .code(200)
        .message("OK")
        .body("""{"ok":true,"success":true}"""
          .toResponseBody("application/json".toMediaType()))
        .build()
    }.build()

    BnrAuthApi("https://unit.test/", client).changePassword(
      token = "pending-first-login-token",
      userId = "BNR-AGT-109",
      currentPassword = "temporary-password",
      newPassword = "permanent-password"
    )

    assertEquals("POST", capturedRequest?.method)
    assertEquals("/api/auth/change-password", capturedRequest?.url?.encodedPath)
    assertEquals("Bearer pending-first-login-token", capturedRequest?.header("Authorization"))
    assertEquals("application/json; charset=utf-8", capturedRequest?.body?.contentType()?.toString())
  }

  @Test
  fun `test WhatsApp parser extracts property details`() {
    val context = ApplicationProvider.getApplicationContext<Context>()
    val repo = CrmRepository(context)
    val testMsg = """
        *DIRECT MANDATE | WORLI*
        Building: Raheja Artesia
        Configuration: 4 BHK Sky Villa
        Carpet Area: 3850 sq ft
        Price: 24.5 Cr
        Contact: 9820011223 (Mr Goenka)
    """.trimIndent()

    val parsed = repo.parseWhatsAppMessage(testMsg)
    assertEquals(PropertyCategory.OUTRIGHT, parsed.extractedCategory)
    assertEquals("Worli", parsed.extractedLocation)
    assertEquals("Raheja Artesia", parsed.extractedBuildingName)
    assertEquals(3850.0, parsed.extractedAreaSqFt, 0.1)
  }

  @Test
  fun `test contact masking utility`() {
    val context = ApplicationProvider.getApplicationContext<Context>()
    val repo = CrmRepository(context)
    val phone = "+91 9892000580"
    val masked = repo.maskPhoneNumber(phone, canViewUnmasked = false)
    val unmasked = repo.maskPhoneNumber(phone, canViewUnmasked = true)

    assertEquals("+91 989 •••••", masked)
    assertEquals(phone, unmasked)
  }

  @Test
  fun `test employee independent theme preferences and default light mode`() {
    val context = ApplicationProvider.getApplicationContext<Context>()
    val sessionManager = SessionManager(context)

    val adminId = "BNR-ADM-001"
    val agentId = "BNR-AGT-101"

    // Default theme must be Light Mode (false)
    assertFalse(sessionManager.getThemePreference(adminId))
    assertFalse(sessionManager.getThemePreference(agentId))
    assertFalse(sessionManager.getThemePreference(null))

    // Admin switches to Dark Mode
    sessionManager.setThemePreference(adminId, isDark = true)
    assertTrue(sessionManager.getThemePreference(adminId))

    // Agent must still independently be Light Mode (false)
    assertFalse(sessionManager.getThemePreference(agentId))

    // Agent switches to Dark Mode as well
    sessionManager.setThemePreference(agentId, isDark = true)
    assertTrue(sessionManager.getThemePreference(agentId))

    // Admin switches back to Light Mode
    sessionManager.setThemePreference(adminId, isDark = false)
    assertFalse(sessionManager.getThemePreference(adminId))
    // Agent still remains in Dark Mode
    assertTrue(sessionManager.getThemePreference(agentId))

    // Preferences persist across new SessionManager instances
    val newSessionManager = SessionManager(context)
    assertFalse(newSessionManager.getThemePreference(adminId))
    assertTrue(newSessionManager.getThemePreference(agentId))
  }
}
