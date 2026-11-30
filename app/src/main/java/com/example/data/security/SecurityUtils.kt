package com.example.data.security

import java.security.MessageDigest
import java.security.SecureRandom

object SecurityUtils {
    private val secureRandom = SecureRandom()

    fun generateSalt(): String {
        val saltBytes = ByteArray(16)
        secureRandom.nextBytes(saltBytes)
        return saltBytes.joinToString("") { "%02x".format(it) }
    }

    fun hashPassword(password: String, salt: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
        val input = "$salt:$password:BNR_PEPPER_2026"
        var hash = digest.digest(input.toByteArray(Charsets.UTF_8))
        // Multiple iterations to prevent brute-force attacks
        repeat(1000) {
            digest.reset()
            hash = digest.digest(hash)
        }
        return hash.joinToString("") { "%02x".format(it) }
    }

    fun verifyPassword(password: String, salt: String, expectedHash: String): Boolean {
        val calculatedHash = hashPassword(password, salt)
        return calculatedHash == expectedHash
    }

    fun isPasswordStrongEnough(password: String): Pair<Boolean, String?> {
        if (password.length < 6) {
            return Pair(false, "Password must be at least 6 characters long")
        }
        return Pair(true, null)
    }
}
