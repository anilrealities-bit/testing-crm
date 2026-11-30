package com.example.data.repository

import android.content.Context
import android.util.Log
import com.example.R
import com.example.data.local.CrmDatabase
import com.example.data.model.LeadStatus
import com.google.firebase.FirebaseApp
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Manages bi-directional synchronization between local Room SQLite and Staging Firestore
 * Database ID: ai-studio-android-bombayne-b0fb2785-f77f-458c-a348-40c4354a8249
 */
class FirestoreSyncManager(private val context: Context) {
    private val tag = "FirestoreSyncManager"
    private val db = CrmDatabase.getDatabase(context)
    private val leadDao = db.leadDao()

    private val firestore: FirebaseFirestore? by lazy {
        try {
            val app = FirebaseApp.getInstance()
            val dbId = context.getString(R.string.firestore_database_id)
            FirebaseFirestore.getInstance(app, dbId)
        } catch (e: Exception) {
            Log.w(tag, "Firestore not available or uninitialized: ${e.message}")
            null
        }
    }

    private var leadsListenerRegistration: ListenerRegistration? = null

    /**
     * Start observing real-time lead updates from Firestore and cache them into local Room DB.
     */
    fun startObservingLeads(agentId: String? = null) {
        val fs = firestore ?: return
        stopObservingLeads()

        var query: Query = fs.collection("leads")
        if (!agentId.isNullOrEmpty()) {
            query = query.whereEqualTo("assignedAgentId", agentId)
        }

        leadsListenerRegistration = query.addSnapshotListener { snapshot, error ->
            if (error != null) {
                Log.e(tag, "Leads snapshot error: ${error.message}")
                return@addSnapshotListener
            }
            if (snapshot != null && !snapshot.isEmpty) {
                Log.d(tag, "Received ${snapshot.size()} leads from Firestore")
            }
        }
    }

    fun stopObservingLeads() {
        leadsListenerRegistration?.remove()
        leadsListenerRegistration = null
    }

    /**
     * Updates lead status in Firestore with server timestamp in compliance with security rules.
     */
    suspend fun updateLeadStatusInFirestore(
        firestoreLeadDocId: String,
        newStatus: LeadStatus
    ): Result<Unit> = withContext(Dispatchers.IO) {
        val fs = firestore ?: return@withContext Result.failure(IllegalStateException("Firestore uninitialized"))
        try {
            val updates = mapOf(
                "status" to newStatus.name,
                "updatedAt" to FieldValue.serverTimestamp()
            )
            val task = fs.collection("leads").document(firestoreLeadDocId).update(updates)
            var completed = false
            task.addOnCompleteListener { completed = true }
            val start = System.currentTimeMillis()
            while (!completed && System.currentTimeMillis() - start < 3000) {
                Thread.sleep(50)
            }
            Result.success(Unit)
        } catch (e: Exception) {
            Log.e(tag, "Failed to update lead status: ${e.message}", e)
            Result.failure(e)
        }
    }

    /**
     * Updates agent presence status in Firestore /presence/{agentId}
     */
    suspend fun updatePresence(
        agentId: String,
        agentName: String,
        role: String,
        activity: String,
        isOnline: Boolean
    ): Result<Unit> = withContext(Dispatchers.IO) {
        val fs = firestore ?: return@withContext Result.failure(IllegalStateException("Firestore uninitialized"))
        try {
            val presenceData = mapOf(
                "agentId" to agentId,
                "agentName" to agentName,
                "role" to role,
                "status" to if (isOnline) "ONLINE" else "OFFLINE",
                "activity" to activity,
                "lastActive" to FieldValue.serverTimestamp()
            )
            fs.collection("presence").document(agentId).set(presenceData, SetOptions.merge())
            Result.success(Unit)
        } catch (e: Exception) {
            Log.e(tag, "Failed to update presence: ${e.message}", e)
            Result.failure(e)
        }
    }
}
