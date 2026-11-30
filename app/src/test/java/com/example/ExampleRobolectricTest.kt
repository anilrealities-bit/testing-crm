package com.example

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.example.data.model.PropertyCategory
import com.example.data.model.UserRole
import com.example.data.repository.CrmRepository
import com.example.data.security.SecurityUtils
import com.example.data.security.SessionManager
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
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
  fun `test secure authentication in repository`() = runBlocking {
    val context = ApplicationProvider.getApplicationContext<Context>()
    val repo = CrmRepository(context)
    repo.initializePreloadedDataIfEmpty()

    // Test valid Admin authentication
    val adminAuth = repo.authenticateUser("BNR-ADM-001", "admin123")
    assertTrue(adminAuth.isSuccess)
    assertEquals("Anil Patil", adminAuth.getOrNull()?.name)
    assertEquals(UserRole.ADMIN, adminAuth.getOrNull()?.role)

    // Test valid Sales Agent authentication
    val agentAuth = repo.authenticateUser("BNR-AGT-101", "agent123")
    assertTrue(agentAuth.isSuccess)
    assertEquals("Rohan Mehta", agentAuth.getOrNull()?.name)
    assertEquals(UserRole.SALES_AGENT, agentAuth.getOrNull()?.role)

    // Test invalid password rejection
    val invalidPass = repo.authenticateUser("BNR-ADM-001", "wrongpass")
    assertTrue(invalidPass.isFailure)

    // Test non-existent user rejection
    val nonExistent = repo.authenticateUser("UNKNOWN-USER", "admin123")
    assertTrue(nonExistent.isFailure)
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
