package com.example.data.repository

import android.content.Context
import com.example.data.local.CrmDatabase
import com.example.data.remote.BnrAuthApi
import com.example.data.model.*
import com.example.data.security.SecurityUtils
import com.example.data.security.SessionManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.firstOrNull
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.*
import java.util.regex.Pattern

class CrmRepository(context: Context) {
    private val db = CrmDatabase.getDatabase(context)
    val userDao = db.userDao()
    val propertyDao = db.propertyDao()
    val leadDao = db.leadDao()
    val activityDao = db.activityDao()
    val attendanceDao = db.attendanceDao()
    val whatsAppInboxDao = db.whatsAppInboxDao()
    val sessionManager = SessionManager(context)
    private val authApi = BnrAuthApi()

    suspend fun initializePreloadedDataIfEmpty() = withContext(Dispatchers.IO) {
        if (userDao.getUserCount() > 0) return@withContext

        // 1. Preload Users with SHA-256 Salted Passwords
        val adminSalt = com.example.data.security.SecurityUtils.generateSalt()
        val admin = User(
            userId = "BNR-ADM-001",
            name = "Anil Patil",
            email = "anilrealities@gmail.com",
            phone = "+91 9892000580",
            role = UserRole.ADMIN,
            passwordHash = com.example.data.security.SecurityUtils.hashPassword("admin123", adminSalt),
            passwordSalt = adminSalt,
            canViewUnmaskedContacts = true,
            targetMonthlyBrokerage = 2500000.0,
            createdAt = System.currentTimeMillis() - 30L * 86400000L,
            lastLoginAt = System.currentTimeMillis()
        )
        userDao.insertUser(admin)

        val agent1Salt = com.example.data.security.SecurityUtils.generateSalt()
        val agent1 = User(
            userId = "BNR-AGT-101",
            name = "Rohan Mehta",
            email = "rohan@bombaynest.com",
            phone = "+91 9820112233",
            role = UserRole.SALES_AGENT,
            passwordHash = com.example.data.security.SecurityUtils.hashPassword("agent123", agent1Salt),
            passwordSalt = agent1Salt,
            canViewUnmaskedContacts = false,
            targetMonthlyBrokerage = 800000.0,
            createdAt = System.currentTimeMillis() - 20L * 86400000L,
            lastLoginAt = System.currentTimeMillis() - 7200000L // 2 hours ago
        )

        val agent2Salt = com.example.data.security.SecurityUtils.generateSalt()
        val agent2 = User(
            userId = "BNR-AGT-102",
            name = "Pooja Sharma",
            email = "pooja@bombaynest.com",
            phone = "+91 9833445566",
            role = UserRole.SALES_AGENT,
            passwordHash = com.example.data.security.SecurityUtils.hashPassword("agent123", agent2Salt),
            passwordSalt = agent2Salt,
            canViewUnmaskedContacts = false,
            targetMonthlyBrokerage = 600000.0,
            createdAt = System.currentTimeMillis() - 15L * 86400000L,
            lastLoginAt = System.currentTimeMillis() - 3600000L
        )

        val agent3Salt = com.example.data.security.SecurityUtils.generateSalt()
        val agent3 = User(
            userId = "BNR-AGT-103",
            name = "Vikram Singhania",
            email = "vikram@bombaynest.com",
            phone = "+91 9811223344",
            role = UserRole.SALES_AGENT,
            passwordHash = com.example.data.security.SecurityUtils.hashPassword("agent123", agent3Salt),
            passwordSalt = agent3Salt,
            canViewUnmaskedContacts = false,
            targetMonthlyBrokerage = 1000000.0,
            createdAt = System.currentTimeMillis() - 10L * 86400000L,
            lastLoginAt = System.currentTimeMillis() - 1800000L
        )
        userDao.insertUser(agent1)
        userDao.insertUser(agent2)
        userDao.insertUser(agent3)

        // 2. Preload South Mumbai Luxury Properties
        val p1 = Property(
            title = "Raheja Artesia Sea-Facing Sky Villa",
            category = PropertyCategory.OUTRIGHT,
            propertyType = "4 BHK Luxury Apartment",
            location = "Worli",
            exactBuildingName = "Raheja Artesia",
            carpetAreaSqFt = 3850.0,
            saleableAreaSqFt = 5200.0,
            configuration = "4 BHK + Maid Room",
            rentOrSalePrice = 245000000.0, // 24.5 Cr
            depositAmount = 0.0,
            furnishingStatus = "Bare Shell Designer Ready",
            floor = "32nd Floor",
            parkingSpaces = 4,
            frontage = "Panoramic Arabian Sea View",
            ownerName = "Harshvardhan Goenka",
            ownerContact = "+91 9820011223",
            brokerName = "Direct Owner Exclusive",
            brokerContact = "",
            photoResourceName = "logo_mark_navy",
            description = "Iconic ultra-luxury residence next to TV Industrial Estate, Worli. Triple height entrance lobby, private elevator foyer, uninterrupted Bandra-Worli Sea Link views.",
            availabilityStatus = PropertyAvailability.AVAILABLE,
            addedDate = System.currentTimeMillis() - 5L * 86400000L,
            assignedAgentId = "BNR-AGT-101",
            assignedAgentName = "Rohan Mehta",
            internalRemarks = "Owner expects 2% brokerage on deal closure. Key with site supervisor Mr. Jadhav.",
            expectedBrokerage = 4900000.0
        )

        val p2 = Property(
            title = "Lodha World One Icon Residence",
            category = PropertyCategory.LEASING,
            propertyType = "3 BHK Luxury Apartment",
            location = "Lower Parel",
            exactBuildingName = "Lodha World One",
            carpetAreaSqFt = 2200.0,
            saleableAreaSqFt = 3100.0,
            configuration = "3 BHK",
            rentOrSalePrice = 380000.0, // 3.8L / month
            depositAmount = 2000000.0, // 20L deposit
            furnishingStatus = "Fully Furnished Italian Marble",
            floor = "54th Floor",
            parkingSpaces = 3,
            frontage = "City Skyline & Race Course View",
            ownerName = "Vikramaditya Birla",
            ownerContact = "+91 9821098765",
            brokerName = "Prime Capital Real Estate",
            brokerContact = "+91 9822334455",
            photoResourceName = "logo_mark_navy",
            description = "World Crest / World One tower in Upper Worli / Lower Parel. Curated interiors by Armani/Casa, private concierge, Olympic pool and spa.",
            availabilityStatus = PropertyAvailability.AVAILABLE,
            addedDate = System.currentTimeMillis() - 8L * 86400000L,
            assignedAgentId = "BNR-AGT-102",
            assignedAgentName = "Pooja Sharma",
            internalRemarks = "1 month brokerage side-by-side. Corporate lease only.",
            expectedBrokerage = 380000.0
        )

        val p3 = Property(
            title = "Palais Royale Grand Penthouse",
            category = PropertyCategory.OUTRIGHT,
            propertyType = "5 BHK Ultra Luxury Penthouse",
            location = "Worli",
            exactBuildingName = "Palais Royale",
            carpetAreaSqFt = 6500.0,
            saleableAreaSqFt = 9200.0,
            configuration = "5 BHK Duplex Penthouse",
            rentOrSalePrice = 480000000.0, // 48 Cr
            depositAmount = 0.0,
            furnishingStatus = "Semi Furnished Luxury Specs",
            floor = "60th Floor (Top Level)",
            parkingSpaces = 6,
            frontage = "360-Degree Ocean & Mumbai Harbour",
            ownerName = "Dr. Cyrus Poonawalla Estate",
            ownerContact = "+91 9822055667",
            brokerName = "Direct Owner",
            brokerContact = "",
            photoResourceName = "logo_mark_navy",
            description = "The highest pinnacle in South Mumbai. Private plunge pool, double-height living room, helipad access, and LEED Platinum rated engineering.",
            availabilityStatus = PropertyAvailability.UNDER_OFFER,
            addedDate = System.currentTimeMillis() - 12L * 86400000L,
            assignedAgentId = "BNR-AGT-103",
            assignedAgentName = "Vikram Singhania",
            internalRemarks = "Under active negotiation with HNI client at 46.5 Cr. Token expected this week.",
            expectedBrokerage = 9600000.0
        )

        val p4 = Property(
            title = "One BKC Grade-A Corporate Suite",
            category = PropertyCategory.COMMERCIAL,
            propertyType = "Commercial Office Space",
            location = "Bandra Kurla Complex",
            exactBuildingName = "One BKC (C Wing)",
            carpetAreaSqFt = 5400.0,
            saleableAreaSqFt = 7800.0,
            configuration = "Grade-A Corporate Bare Shell",
            rentOrSalePrice = 950000.0, // 9.5 Lakh/mo leasing
            depositAmount = 5700000.0, // 6 months deposit
            furnishingStatus = "Bare Shell with Central HVAC",
            floor = "9th Floor",
            parkingSpaces = 8,
            frontage = "Main BKC Avenue Frontage",
            ownerName = "K Raheja Investment Trust",
            ownerContact = "+91 9892012345",
            brokerName = "CBRE Shared Mandate",
            brokerContact = "+91 9811224466",
            photoResourceName = "logo_mark_navy",
            description = "Premier financial district address. 100% DG power backup, high-speed Otis elevators, IGBC Gold certified, approved for Multinational Banks and PE firms.",
            availabilityStatus = PropertyAvailability.AVAILABLE,
            addedDate = System.currentTimeMillis() - 4L * 86400000L,
            assignedAgentId = "BNR-AGT-101",
            assignedAgentName = "Rohan Mehta",
            internalRemarks = "Looking for 5-9 year lock-in tenant. Standard commercial brokerage applies.",
            expectedBrokerage = 950000.0
        )

        val p5 = Property(
            title = "Prabhadevi Horizon Luxury Apartment",
            category = PropertyCategory.RESIDENTIAL,
            propertyType = "3 BHK Luxury Apartment",
            location = "Prabhadevi",
            exactBuildingName = "Beaumonde Towers",
            carpetAreaSqFt = 1950.0,
            saleableAreaSqFt = 2700.0,
            configuration = "3 BHK + Deck",
            rentOrSalePrice = 112000000.0, // 11.2 Cr
            depositAmount = 0.0,
            furnishingStatus = "Fully Furnished Modern Luxe",
            floor = "21st Floor",
            parkingSpaces = 2,
            frontage = "Siddhivinayak Temple & Sea Glimpse",
            ownerName = "Sunita Godrej",
            ownerContact = "+91 9819076543",
            brokerName = "Direct Owner Mandate",
            brokerContact = "",
            photoResourceName = "logo_mark_navy",
            description = "Centrally situated in Prabhadevi, 5 mins from Worli and Dadar. Reputed society with badminton court, gym, banquet hall, and high security.",
            availabilityStatus = PropertyAvailability.AVAILABLE,
            addedDate = System.currentTimeMillis() - 2L * 86400000L,
            assignedAgentId = "BNR-AGT-102",
            assignedAgentName = "Pooja Sharma",
            internalRemarks = "Clear title, immediate registration possible.",
            expectedBrokerage = 2240000.0
        )

        propertyDao.insertProperty(p1)
        propertyDao.insertProperty(p2)
        propertyDao.insertProperty(p3)
        propertyDao.insertProperty(p4)
        propertyDao.insertProperty(p5)

        // 3. Preload Real Leads
        val l1 = Lead(
            clientName = "Rajesh Jhunjhunwala",
            mobileNumber = "+91 9820055443",
            requirement = "Looking for 4 BHK sea-facing outright property in Worli for self-use.",
            propertyCategory = PropertyCategory.OUTRIGHT,
            preferredLocation = "Worli",
            budget = 250000000.0, // 25 Cr
            areaRequirementSqFt = 3500.0,
            configuration = "4 BHK",
            leadSource = "HNI Referral",
            assignedAgentId = "BNR-AGT-101",
            assignedAgentName = "Rohan Mehta",
            assignedAt = System.currentTimeMillis() - 48L * 3600000L,
            status = LeadStatus.SITE_VISIT,
            nextFollowUpDate = System.currentTimeMillis() + 4L * 3600000L,
            comments = "Site visit conducted at Raheja Artesia yesterday. Client loved the 32nd floor view. Scheduled family visit tomorrow at 4 PM.",
            matchedPropertyId = 1L,
            dealValue = 245000000.0,
            closedBrokerage = 4900000.0,
            lastAgentResponseMinutes = 15,
            createdAt = System.currentTimeMillis() - 48L * 3600000L,
            updatedAt = System.currentTimeMillis() - 2L * 3600000L
        )

        val l2 = Lead(
            clientName = "Natasha Godrej",
            mobileNumber = "+91 9820987654",
            requirement = "Requires 3 BHK furnished luxury apartment on corporate lease in Lower Parel.",
            propertyCategory = PropertyCategory.LEASING,
            preferredLocation = "Lower Parel",
            budget = 400000.0, // 4L / mo
            areaRequirementSqFt = 2200.0,
            configuration = "3 BHK",
            leadSource = "Housing.com",
            assignedAgentId = "BNR-AGT-102",
            assignedAgentName = "Pooja Sharma",
            assignedAt = System.currentTimeMillis() - 24L * 3600000L,
            status = LeadStatus.NEGOTIATION,
            nextFollowUpDate = System.currentTimeMillis() + 2L * 3600000L,
            comments = "Offered 3.6L/month for Lodha World One. Discussing with owner Birla Rep regarding deposit terms.",
            matchedPropertyId = 2L,
            dealValue = 380000.0,
            closedBrokerage = 380000.0,
            lastAgentResponseMinutes = 8,
            createdAt = System.currentTimeMillis() - 24L * 3600000L,
            updatedAt = System.currentTimeMillis() - 3L * 3600000L
        )

        val l3 = Lead(
            clientName = "Aditya Singhania",
            mobileNumber = "+91 9811998877",
            requirement = "Ultra-luxury Penthouse outright purchase in South Mumbai. Top floor mandatory.",
            propertyCategory = PropertyCategory.OUTRIGHT,
            preferredLocation = "Worli",
            budget = 500000000.0, // 50 Cr
            areaRequirementSqFt = 6000.0,
            configuration = "5 BHK Penthouse",
            leadSource = "Direct Walk-in",
            assignedAgentId = "BNR-AGT-103",
            assignedAgentName = "Vikram Singhania",
            assignedAt = System.currentTimeMillis() - 72L * 3600000L,
            status = LeadStatus.INTERESTED,
            nextFollowUpDate = System.currentTimeMillis() + 24L * 3600000L,
            comments = "Shared brochure and floor plans of Palais Royale 60th Floor. Meeting with legal team on Thursday.",
            matchedPropertyId = 3L,
            dealValue = 480000000.0,
            closedBrokerage = 9600000.0,
            lastAgentResponseMinutes = 12,
            createdAt = System.currentTimeMillis() - 72L * 3600000L,
            updatedAt = System.currentTimeMillis() - 10L * 3600000L
        )

        val l4 = Lead(
            clientName = "Karan Johar Film Studio Office",
            mobileNumber = "+91 9820123987",
            requirement = "Requires 5000 sqft commercial office in BKC or Lower Parel with ample parking.",
            propertyCategory = PropertyCategory.COMMERCIAL,
            preferredLocation = "Bandra Kurla Complex",
            budget = 1000000.0, // 10L / mo
            areaRequirementSqFt = 5000.0,
            configuration = "Grade-A Commercial",
            leadSource = "WhatsApp Broadcast",
            assignedAgentId = "BNR-AGT-101",
            assignedAgentName = "Rohan Mehta",
            assignedAt = System.currentTimeMillis() - 10L * 3600000L,
            status = LeadStatus.CONTACTED,
            nextFollowUpDate = System.currentTimeMillis() + 6L * 3600000L,
            comments = "Spoke with Admin Head Mr. Deshmukh. Sent One BKC C-wing specs. Site visit requested this Friday.",
            matchedPropertyId = 4L,
            dealValue = 950000.0,
            closedBrokerage = 950000.0,
            lastAgentResponseMinutes = 20,
            createdAt = System.currentTimeMillis() - 10L * 3600000L,
            updatedAt = System.currentTimeMillis() - 5L * 3600000L
        )

        val l5 = Lead(
            clientName = "Dr. Farokh Udwadia",
            mobileNumber = "+91 9820011999",
            requirement = "3 BHK near Breach Candy or Prabhadevi for medical practice consultant residence.",
            propertyCategory = PropertyCategory.RESIDENTIAL,
            preferredLocation = "Prabhadevi",
            budget = 120000000.0, // 12 Cr
            areaRequirementSqFt = 1800.0,
            configuration = "3 BHK",
            leadSource = "99acres",
            assignedAgentId = "",
            assignedAgentName = "",
            assignedAt = 0L,
            status = LeadStatus.NEW,
            nextFollowUpDate = System.currentTimeMillis() + 1L * 3600000L,
            comments = "Inbound query just received online. Unassigned lead awaiting admin allocation.",
            createdAt = System.currentTimeMillis() - 1L * 3600000L,
            updatedAt = System.currentTimeMillis() - 1L * 3600000L
        )

        val l6 = Lead(
            clientName = "Sunil Mittal Trust",
            mobileNumber = "+91 9810012345",
            requirement = "4 BHK sea-facing high floor outright Mumbai residence.",
            propertyCategory = PropertyCategory.OUTRIGHT,
            preferredLocation = "Worli",
            budget = 220000000.0,
            areaRequirementSqFt = 3400.0,
            configuration = "4 BHK",
            leadSource = "HNI Referral",
            assignedAgentId = "BNR-AGT-101",
            assignedAgentName = "Rohan Mehta",
            assignedAt = System.currentTimeMillis() - 150L * 3600000L,
            status = LeadStatus.CONVERTED,
            nextFollowUpDate = 0L,
            comments = "Deal successfully registered at Worli sub-registrar office. Full brokerage ₹44,00,000 received.",
            dealValue = 220000000.0,
            closedBrokerage = 4400000.0,
            lastAgentResponseMinutes = 10,
            createdAt = System.currentTimeMillis() - 150L * 3600000L,
            updatedAt = System.currentTimeMillis() - 20L * 3600000L
        )

        leadDao.insertLead(l1)
        leadDao.insertLead(l2)
        leadDao.insertLead(l3)
        leadDao.insertLead(l4)
        leadDao.insertLead(l5)
        leadDao.insertLead(l6)

        // 4. Preload Activities
        activityDao.insertActivity(
            AgentActivity(
                agentId = "BNR-AGT-101",
                agentName = "Rohan Mehta",
                leadId = 1L,
                leadName = "Rajesh Jhunjhunwala",
                propertyId = 1L,
                propertyTitle = "Raheja Artesia Sea-Facing Sky Villa",
                activityType = ActivityType.SITE_VISIT_COMPLETED,
                notes = "Conducted high-priority site visit. Client accompanied by architect. Satisfied with carpet area measurement.",
                timestamp = System.currentTimeMillis() - 2L * 3600000L
            )
        )
        activityDao.insertActivity(
            AgentActivity(
                agentId = "BNR-AGT-101",
                agentName = "Rohan Mehta",
                leadId = 1L,
                leadName = "Rajesh Jhunjhunwala",
                activityType = ActivityType.TWO_HOUR_UPDATE,
                notes = "Mandatory 2-Hour Update: Checked with client's banker regarding stamp duty preparation. All documentation in order.",
                timestamp = System.currentTimeMillis() - 2L * 3600000L
            )
        )

        // 5. Preload Today's Attendance
        val todayStr = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())
        attendanceDao.insertAttendance(
            AttendanceRecord(
                agentId = "BNR-AGT-101",
                agentName = "Rohan Mehta",
                dateString = todayStr,
                clockInTime = System.currentTimeMillis() - 6L * 3600000L,
                isLateLogin = false,
                status = "PRESENT"
            )
        )
        attendanceDao.insertAttendance(
            AttendanceRecord(
                agentId = "BNR-AGT-102",
                agentName = "Pooja Sharma",
                dateString = todayStr,
                clockInTime = System.currentTimeMillis() - 5L * 3600000L,
                isLateLogin = true, // Logged in at 10:25 AM
                status = "PRESENT"
            )
        )

        // 6. Preload WhatsApp Inbox sample forwarded messages
        val rawMsg1 = """
            *DIRECT MANDATE | WORLI SEA FACE*
            Available for Outright sale:
            Building: Samudra Mahal, Worli
            Configuration: 3 BHK Grand Apartment
            Carpet Area: 2150 sq ft
            Floor: 18th Floor, Unblocked Sea View
            Price: 22.50 Cr Negotiable
            Car Parks: 2 Covered
            Owner: Anand Jain
            Contact: 9820088991
            Brokerage: 1% each side. Keys with me.
        """.trimIndent()

        val parsed1 = parseWhatsAppMessage(rawMsg1, "Broker Broadcast Group - South Mumbai Prime")
        whatsAppInboxDao.insertMessage(parsed1)

        val rawMsg2 = """
            *COMMERCIAL LEASING | LOWER PAREL*
            Grade A commercial office available:
            Location: Marathon Futurex, Lower Parel West
            Carpet: 4200 sqft bare shell with VRV AC
            Rent: Rs 195/sqft (8.19 Lakhs / month)
            Deposit: 6 months
            Direct Contact: 9821144332 (Mr. Mehta - Owner Rep)
            Immediate possession.
        """.trimIndent()
        val parsed2 = parseWhatsAppMessage(rawMsg2, "BKC & Lower Parel Commercial Exchange")
        whatsAppInboxDao.insertMessage(parsed2)
    }

    // --- WhatsApp Message Parser Engine ---
    fun parseWhatsAppMessage(raw: String, sender: String = "WhatsApp Forward"): WhatsAppInboxMessage {
        val lower = raw.lowercase()

        // 1. Category
        val isLeasing = lower.contains("rent") || lower.contains("lease") || lower.contains("/month") || lower.contains("/mo")
        val isCommercial = lower.contains("commercial") || lower.contains("office") || lower.contains("retail") || lower.contains("showroom") || lower.contains("bare shell")

        val category = when {
            isCommercial && isLeasing -> PropertyCategory.COMMERCIAL
            isCommercial -> PropertyCategory.COMMERCIAL
            isLeasing -> PropertyCategory.LEASING
            else -> PropertyCategory.OUTRIGHT
        }

        // 2. Configuration
        val configPattern = Pattern.compile("(?i)(\\d\\s*(?:bhk|bedroom|rk)|commercial bare shell|office space|duplex|penthouse)")
        val configMatcher = configPattern.matcher(raw)
        val configuration = if (configMatcher.find()) configMatcher.group(1).uppercase() else if (isCommercial) "Commercial Office" else "3 BHK"

        // 3. Location (South Mumbai Key Suburbs)
        val locations = listOf(
            "Worli", "Lower Parel", "Bandra West", "Prabhadevi", "Colaba", "Nariman Point",
            "BKC", "Bandra Kurla Complex", "Mahalaxmi", "Marine Drive", "Breach Candy",
            "Altamount Road", "Tardeo", "Dadar", "Juhu", "Khar"
        )
        val detectedLocation = locations.firstOrNull { raw.contains(it, ignoreCase = true) } ?: "Worli, South Mumbai"

        // 4. Building Name
        val buildingKeywords = listOf("Building:", "Bldg:", "Tower:", "Towers:", "Complex:", "Project:")
        var detectedBuilding = ""
        for (kw in buildingKeywords) {
            val idx = raw.indexOf(kw, ignoreCase = true)
            if (idx != -1) {
                val after = raw.substring(idx + kw.length).trim()
                val line = after.lines().firstOrNull()?.replace("*", "")?.trim() ?: ""
                if (line.isNotBlank()) {
                    detectedBuilding = line.split(",").first().trim()
                    break
                }
            }
        }
        if (detectedBuilding.isBlank()) {
            val commonBuildings = listOf(
                "Samudra Mahal", "Marathon Futurex", "Raheja Artesia", "Lodha World One", "Palais Royale",
                "Ahuja Towers", "Peninsula Business Park", "One BKC", "Beaumonde", "IL Palazzo", "Tahiti"
            )
            detectedBuilding = commonBuildings.firstOrNull { raw.contains(it, ignoreCase = true) } ?: "Prime Luxury Tower"
        }

        // 5. Carpet Area
        val areaPattern = Pattern.compile("(?i)(\\d[\\d,]*)\\s*(?:sq\\.?\\s*ft|sqft|carpet)")
        val areaMatcher = areaPattern.matcher(raw)
        val area = if (areaMatcher.find()) {
            areaMatcher.group(1).replace(",", "").toDoubleOrNull() ?: 2150.0
        } else {
            2150.0
        }

        // 6. Price
        var price = 0.0
        val crPattern = Pattern.compile("(?i)(\\d+(?:\\.\\d+)?)\\s*cr")
        val crMatcher = crPattern.matcher(raw)
        if (crMatcher.find()) {
            val crVal = crMatcher.group(1).toDoubleOrNull() ?: 0.0
            price = crVal * 10000000.0
        } else {
            val lakhPattern = Pattern.compile("(?i)(\\d+(?:\\.\\d+)?)\\s*(?:lakh|lakhs|l)")
            val lakhMatcher = lakhPattern.matcher(raw)
            if (lakhMatcher.find()) {
                val lVal = lakhMatcher.group(1).toDoubleOrNull() ?: 0.0
                price = lVal * 100000.0
            } else {
                val numPattern = Pattern.compile("(?i)price:?\\s*rs?\\.?\\s*([\\d,]+)")
                val numMatcher = numPattern.matcher(raw)
                if (numMatcher.find()) {
                    price = numMatcher.group(1).replace(",", "").toDoubleOrNull() ?: 15000000.0
                } else {
                    price = if (isLeasing) 350000.0 else 225000000.0
                }
            }
        }

        // 7. Contact
        val phonePattern = Pattern.compile("(?<!\\d)(?:\\+91[\\s-]?)?[6-9]\\d{4}[\\s-]?\\d{5}(?!\\d)")
        val phoneMatcher = phonePattern.matcher(raw)
        val contact = if (phoneMatcher.find()) {
            val clean = phoneMatcher.group(0).replace(" ", "").replace("-", "")
            if (!clean.startsWith("+91")) "+91 $clean" else clean
        } else {
            "+91 9820088991"
        }

        // 8. Owner / Broker
        val namePattern = Pattern.compile("(?i)(?:owner|contact|broker|mr\\.?|keys with):?\\s*([a-zA-Z\\s]{3,25})")
        val nameMatcher = namePattern.matcher(raw)
        val ownerName = if (nameMatcher.find()) {
            nameMatcher.group(1).replace("*", "").trim()
        } else {
            "Verified Mandate Contact"
        }

        val propType = when {
            isCommercial -> "Commercial Office Space"
            configuration.contains("PENTHOUSE", ignoreCase = true) -> "Ultra Luxury Penthouse"
            else -> "$configuration Luxury Apartment"
        }

        return WhatsAppInboxMessage(
            rawMessage = raw,
            senderInfo = sender,
            extractedPropertyType = propType,
            extractedCategory = category,
            extractedLocation = detectedLocation,
            extractedBuildingName = detectedBuilding,
            extractedAreaSqFt = area,
            extractedConfiguration = configuration,
            extractedPrice = price,
            extractedDeposit = if (isLeasing) price * 6 else 0.0,
            extractedFurnishing = if (lower.contains("bare shell")) "Bare Shell" else if (lower.contains("furnished")) "Fully Furnished" else "Semi Furnished",
            extractedContact = contact,
            extractedOwnerBrokerName = ownerName,
            extractedRemarks = "Auto-extracted from WhatsApp broadcast. Ready for one-click approval.",
            isPotentialDuplicate = false
        )
    }

    // --- Duplicate Property Checker ---
    suspend fun checkPropertyDuplicate(contact: String, location: String, buildingName: String, config: String): Property? {
        return propertyDao.findDuplicateProperty(contact.trim(), location.trim(), buildingName.trim(), config.trim())
    }

    // --- Contact Masking Utility ---
    fun maskPhoneNumber(phone: String, canViewUnmasked: Boolean): String {
        if (canViewUnmasked) return phone
        val trimmed = phone.trim()
        if (trimmed.length < 8) return "••••••••••"
        val prefix = trimmed.take(7) // e.g. "+91 989"
        return "$prefix •••••"
    }

    // --- 2-Hour Update Compliance Engine ---
    suspend fun checkAgentTwoHourUpdateDue(agentId: String): Pair<Boolean, Long> {
        val lastUpdate = activityDao.getLatestTwoHourUpdate(agentId)
        val user = userDao.getUserById(agentId) ?: return Pair(false, 0L)
        val referenceTime = lastUpdate?.timestamp ?: user.lastLoginAt
        if (referenceTime <= 0L) return Pair(false, 0L)

        val elapsedMs = System.currentTimeMillis() - referenceTime
        val twoHoursMs = 2 * 60 * 60 * 1000L // 2 hours
        val isDue = elapsedMs >= twoHoursMs
        val remainingMinutes = if (isDue) 0L else (twoHoursMs - elapsedMs) / 60000L
        return Pair(isDue, remainingMinutes)
    }

    // --- Attendance Clock-In / Clock-Out ---
    suspend fun clockInAgent(agentId: String, agentName: String): AttendanceRecord {
        val todayStr = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())
        val existing = attendanceDao.getTodayAttendance(agentId, todayStr)
        if (existing != null) return existing

        val cal = Calendar.getInstance()
        val hour = cal.get(Calendar.HOUR_OF_DAY)
        val minute = cal.get(Calendar.MINUTE)
        val isLate = (hour > 10) || (hour == 10 && minute > 5)

        val record = AttendanceRecord(
            agentId = agentId,
            agentName = agentName,
            dateString = todayStr,
            clockInTime = System.currentTimeMillis(),
            isLateLogin = isLate,
            status = if (isLate) "LATE LOGIN" else "ON TIME"
        )
        val id = attendanceDao.insertAttendance(record)
        return record.copy(id = id)
    }

    suspend fun clockOutAgent(agentId: String) {
        val todayStr = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())
        val existing = attendanceDao.getTodayAttendance(agentId, todayStr) ?: return
        val clockOut = System.currentTimeMillis()
        val minutesWorked = ((clockOut - existing.clockInTime) / 60000L).toInt()
        attendanceDao.updateAttendance(
            existing.copy(
                clockOutTime = clockOut,
                workingHoursMinutes = minutesWorked,
                status = "COMPLETED"
            )
        )
    }

    // --- CSV Export Generator ---
    fun generateInventoryCsv(properties: List<Property>): String {
        val sb = StringBuilder()
        sb.append("ID,Title,Category,Type,Location,Building,Configuration,CarpetAreaSqFt,PriceINR,Furnishing,Availability,Owner,Contact\n")
        for (p in properties) {
            sb.append("\"${p.id}\",")
            sb.append("\"${p.title.replace("\"", "\"\"")}\",")
            sb.append("\"${p.category}\",")
            sb.append("\"${p.propertyType}\",")
            sb.append("\"${p.location}\",")
            sb.append("\"${p.exactBuildingName}\",")
            sb.append("\"${p.configuration}\",")
            sb.append("\"${p.carpetAreaSqFt}\",")
            sb.append("\"${p.rentOrSalePrice}\",")
            sb.append("\"${p.furnishingStatus}\",")
            sb.append("\"${p.availabilityStatus}\",")
            sb.append("\"${p.ownerName}\",")
            sb.append("\"${p.ownerContact}\"\n")
        }
        return sb.toString()
    }

    fun generateLeadsCsv(leads: List<Lead>): String {
        val sb = StringBuilder()
        sb.append("ID,ClientName,Mobile,Requirement,Category,Location,BudgetINR,Configuration,Status,AssignedAgent,Source\n")
        for (l in leads) {
            sb.append("\"${l.id}\",")
            sb.append("\"${l.clientName}\",")
            sb.append("\"${l.mobileNumber}\",")
            sb.append("\"${l.requirement.replace("\"", "\"\"")}\",")
            sb.append("\"${l.propertyCategory}\",")
            sb.append("\"${l.preferredLocation}\",")
            sb.append("\"${l.budget}\",")
            sb.append("\"${l.configuration}\",")
            sb.append("\"${l.status}\",")
            sb.append("\"${l.assignedAgentName}\",")
            sb.append("\"${l.leadSource}\"\n")
        }
        return sb.toString()
    }

    // --- Secure Authentication & Session Management ---
    private fun toLocalAuthenticatedUser(
        remote: BnrAuthApi.AuthenticatedUser,
        existing: User? = null
    ): User {
        val role = when (remote.role.trim().uppercase().replace('-', '_').replace(' ', '_')) {
            "ADMIN", "ROOT_ADMIN" -> UserRole.ADMIN
            "MANAGER" -> UserRole.MANAGER
            "SALES_AGENT", "ASSOCIATE", "AGENT" -> UserRole.SALES_AGENT
            else -> throw IllegalStateException("Unsupported CRM account role: ${remote.role}")
        }
        if (remote.id.isBlank() || remote.name.isBlank()) {
            throw IllegalStateException("The CRM server returned an incomplete employee profile.")
        }
        return User(
            userId = remote.id,
            name = remote.name,
            email = remote.email,
            phone = remote.phone,
            role = role,
            // Never cache a server password or password hash on the mobile device.
            passwordHash = "",
            passwordSalt = "",
            status = UserStatus.ACTIVE,
            canViewUnmaskedContacts = (role == UserRole.ADMIN),
            mustChangePasswordOnFirstLogin = remote.mustChangePassword,
            targetMonthlyBrokerage = existing?.targetMonthlyBrokerage ?: 500000.0,
            createdAt = existing?.createdAt ?: System.currentTimeMillis(),
            lastLoginAt = System.currentTimeMillis(),
            lastActivityAt = existing?.lastActivityAt ?: 0L
        )
    }

    suspend fun authenticateUser(identifier: String, plainPassword: String): Result<User> = withContext(Dispatchers.IO) {
        try {
            require(identifier.isNotBlank() && plainPassword.isNotBlank()) {
                "Enter your CRM User ID/email and password."
            }
            val login = authApi.login(identifier, plainPassword)
            if (login.user.mustChangePassword) {
                // Keep only the encrypted server token while the first-login gate is active.
                // A pending password-change session must never restore directly into the CRM.
                sessionManager.saveSession("", "", rememberMe = false)
                sessionManager.saveServerToken(login.token)
                return@withContext Result.success(
                    toLocalAuthenticatedUser(login.user)
                )
            }
            val existing = userDao.getUserById(login.user.id)
            val user = toLocalAuthenticatedUser(login.user, existing)
            userDao.insertUser(user)
            sessionManager.saveSession(user.userId, user.role.name, rememberMe = true)
            sessionManager.saveServerToken(login.token)
            Result.success(user)
        } catch (error: Exception) {
            Result.failure(error)
        }
    }

    suspend fun completeFirstLoginPasswordChange(
        userId: String,
        temporaryPassword: String,
        newPassword: String,
        rememberMe: Boolean
    ): Result<User> = withContext(Dispatchers.IO) {
        try {
            require(userId.isNotBlank()) { "Your employee account could not be identified." }
            require(temporaryPassword.isNotBlank()) { "Enter your temporary password again." }
            require(newPassword.length >= 6) { "Permanent password must be at least 6 characters long." }
            val pendingToken = sessionManager.getServerToken()
                ?: throw IllegalStateException("Your first-login session expired. Please sign in again.")
            authApi.changePassword(pendingToken, userId, temporaryPassword, newPassword)
            // Obtain a fresh session using the newly established permanent password.
            val login = authApi.login(userId, newPassword)
            if (login.user.mustChangePassword) {
                throw IllegalStateException("The CRM server still requires a password change. Please contact Admin.")
            }
            // Revoke the temporary-password session after the permanent-password session is issued.
            runCatching { authApi.logout(pendingToken) }
            val existing = userDao.getUserById(login.user.id)
            val user = toLocalAuthenticatedUser(login.user, existing)
            userDao.insertUser(user)
            sessionManager.saveSession(user.userId, user.role.name, rememberMe)
            sessionManager.saveServerToken(login.token)
            Result.success(user)
        } catch (error: Exception) {
            Result.failure(error)
        }
    }

    suspend fun restoreSavedSession(): User? = withContext(Dispatchers.IO) {
        if (!sessionManager.isRememberMeEnabled()) {
            sessionManager.clearSession()
            return@withContext null
        }
        val token = sessionManager.getServerToken()
        if (token.isNullOrBlank()) {
            sessionManager.clearSession()
            return@withContext null
        }
        try {
            val remote = authApi.validateSession(token)
            val existing = userDao.getUserById(remote.id)
            val user = toLocalAuthenticatedUser(remote, existing)
            userDao.insertUser(user)
            sessionManager.saveSession(user.userId, user.role.name, rememberMe = true)
            user
        } catch (_: Exception) {
            sessionManager.clearSession()
            null
        }
    }

    suspend fun logoutServerSession() = withContext(Dispatchers.IO) {
        val token = sessionManager.getServerToken()
        try {
            if (!token.isNullOrBlank()) authApi.logout(token)
        } finally {
            sessionManager.clearSession()
        }
    }

    suspend fun createUserAccount(
        name: String,
        email: String,
        phone: String,
        role: UserRole,
        plainPassword: String,
        canViewUnmasked: Boolean,
        targetBrokerage: Double
    ): Result<User> = withContext(Dispatchers.IO) {
        val (isStrong, error) = com.example.data.security.SecurityUtils.isPasswordStrongEnough(plainPassword)
        if (!isStrong) {
            return@withContext Result.failure(IllegalArgumentException(error ?: "Password is too weak."))
        }

        val existingEmail = userDao.getUserByEmail(email.trim())
        if (existingEmail != null) {
            return@withContext Result.failure(IllegalArgumentException("An employee account with email $email already exists."))
        }

        val count = userDao.getUserCount()
        val prefix = if (role == UserRole.ADMIN) "BNR-ADM" else "BNR-AGT"
        val newUserId = "$prefix-${100 + count + 1}"
        val salt = com.example.data.security.SecurityUtils.generateSalt()
        val passwordHash = com.example.data.security.SecurityUtils.hashPassword(plainPassword.trim(), salt)

        val newUser = User(
            userId = newUserId,
            name = name.trim(),
            email = email.trim(),
            phone = phone.trim(),
            role = role,
            passwordHash = passwordHash,
            passwordSalt = salt,
            canViewUnmaskedContacts = canViewUnmasked,
            targetMonthlyBrokerage = targetBrokerage
        )
        userDao.insertUser(newUser)
        Result.success(newUser)
    }

    suspend fun deleteUserAccount(userId: String): Result<Unit> = withContext(Dispatchers.IO) {
        if (userId == "BNR-ADM-001") {
            return@withContext Result.failure(IllegalStateException("Founder / Master Admin account cannot be deleted."))
        }
        val user = userDao.getUserById(userId)
            ?: return@withContext Result.failure(IllegalArgumentException("User not found."))

        // Reassign any leads belonging to this deleted user to unassigned
        val leads = leadDao.getLeadsForAgent(userId).firstOrNull() ?: emptyList()
        for (lead in leads) {
            leadDao.assignLead(lead.id, "", "Unassigned", System.currentTimeMillis())
        }
        userDao.deleteUserById(userId)
        Result.success(Unit)
    }

    suspend fun resetUserPassword(userId: String, newPlainPassword: String): Result<Unit> = withContext(Dispatchers.IO) {
        val (isStrong, error) = com.example.data.security.SecurityUtils.isPasswordStrongEnough(newPlainPassword)
        if (!isStrong) {
            return@withContext Result.failure(IllegalArgumentException(error ?: "Password is too weak."))
        }
        val salt = com.example.data.security.SecurityUtils.generateSalt()
        val hash = com.example.data.security.SecurityUtils.hashPassword(newPlainPassword.trim(), salt)
        userDao.updatePassword(userId, hash, salt)
        Result.success(Unit)
    }

    suspend fun updateUserContactPermission(userId: String, canView: Boolean): Result<Unit> = withContext(Dispatchers.IO) {
        userDao.updateContactPermission(userId, canView)
        Result.success(Unit)
    }
}
