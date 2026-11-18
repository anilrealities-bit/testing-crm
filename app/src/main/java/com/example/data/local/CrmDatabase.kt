package com.example.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.TypeConverter
import androidx.room.TypeConverters
import com.example.data.model.*

class CrmTypeConverters {
    @TypeConverter
    fun fromUserRole(value: UserRole): String = value.name

    @TypeConverter
    fun toUserRole(value: String): UserRole = runCatching { UserRole.valueOf(value) }.getOrDefault(UserRole.SALES_AGENT)

    @TypeConverter
    fun fromUserStatus(value: UserStatus): String = value.name

    @TypeConverter
    fun toUserStatus(value: String): UserStatus = runCatching { UserStatus.valueOf(value) }.getOrDefault(UserStatus.ACTIVE)

    @TypeConverter
    fun fromPropertyCategory(value: PropertyCategory): String = value.name

    @TypeConverter
    fun toPropertyCategory(value: String): PropertyCategory = runCatching { PropertyCategory.valueOf(value) }.getOrDefault(PropertyCategory.RESIDENTIAL)

    @TypeConverter
    fun fromPropertyAvailability(value: PropertyAvailability): String = value.name

    @TypeConverter
    fun toPropertyAvailability(value: String): PropertyAvailability = runCatching { PropertyAvailability.valueOf(value) }.getOrDefault(PropertyAvailability.AVAILABLE)

    @TypeConverter
    fun fromLeadStatus(value: LeadStatus): String = value.name

    @TypeConverter
    fun toLeadStatus(value: String): LeadStatus = runCatching { LeadStatus.valueOf(value) }.getOrDefault(LeadStatus.NEW)

    @TypeConverter
    fun fromActivityType(value: ActivityType): String = value.name

    @TypeConverter
    fun toActivityType(value: String): ActivityType = runCatching { ActivityType.valueOf(value) }.getOrDefault(ActivityType.FOLLOW_UP_LOG)

    @TypeConverter
    fun fromWhatsAppParseStatus(value: WhatsAppParseStatus): String = value.name

    @TypeConverter
    fun toWhatsAppParseStatus(value: String): WhatsAppParseStatus = runCatching { WhatsAppParseStatus.valueOf(value) }.getOrDefault(WhatsAppParseStatus.PENDING_REVIEW)
}

@Database(
    entities = [
        User::class,
        Property::class,
        Lead::class,
        AgentActivity::class,
        AttendanceRecord::class,
        WhatsAppInboxMessage::class
    ],
    version = 2,
    exportSchema = false
)
@TypeConverters(CrmTypeConverters::class)
abstract class CrmDatabase : RoomDatabase() {
    abstract fun userDao(): UserDao
    abstract fun propertyDao(): PropertyDao
    abstract fun leadDao(): LeadDao
    abstract fun activityDao(): ActivityDao
    abstract fun attendanceDao(): AttendanceDao
    abstract fun whatsAppInboxDao(): WhatsAppInboxDao

    companion object {
        @Volatile
        private var INSTANCE: CrmDatabase? = null

        fun getDatabase(context: Context): CrmDatabase {
            return INSTANCE ?: synchronized(this) {
                val instance = Room.databaseBuilder(
                    context.applicationContext,
                    CrmDatabase::class.java,
                    "bombay_nest_crm.db"
                ).fallbackToDestructiveMigration().build()
                INSTANCE = instance
                instance
            }
        }
    }
}
