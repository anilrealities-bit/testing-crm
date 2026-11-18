package com.example.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.*
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.example.R
import com.example.data.model.*
import com.example.ui.CrmViewModel
import com.example.ui.components.*
import com.example.ui.theme.*

@Composable
fun InventoryScreen(
    viewModel: CrmViewModel
) {
    val properties by viewModel.allProperties.collectAsState()
    val currentUser by viewModel.currentUser.collectAsState()
    val activeAgents by viewModel.activeAgents.collectAsState()

    var selectedCategory by remember { mutableStateOf<PropertyCategory?>(null) }
    var searchQuery by remember { mutableStateOf("") }
    var showAddDialog by remember { mutableStateOf(false) }
    var selectedPropertyForDetail by remember { mutableStateOf<Property?>(null) }
    var showCsvExportDialog by remember { mutableStateOf(false) }

    val filteredProperties = properties.filter { prop ->
        val matchesCategory = selectedCategory == null || prop.category == selectedCategory
        val matchesSearch = searchQuery.isBlank() ||
                prop.title.contains(searchQuery, ignoreCase = true) ||
                prop.exactBuildingName.contains(searchQuery, ignoreCase = true) ||
                prop.location.contains(searchQuery, ignoreCase = true) ||
                prop.configuration.contains(searchQuery, ignoreCase = true) ||
                prop.ownerName.contains(searchQuery, ignoreCase = true)
        matchesCategory && matchesSearch
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 16.dp)
        ) {
            Spacer(modifier = Modifier.height(12.dp))

            // Search Bar & CSV Export Header
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    placeholder = { Text("Search building, location, configuration...") },
                    leadingIcon = {
                        Icon(imageVector = Icons.Default.Search, contentDescription = null, tint = LuxuryGold)
                    },
                    trailingIcon = {
                        if (searchQuery.isNotBlank()) {
                            IconButton(onClick = { searchQuery = "" }) {
                                Icon(imageVector = Icons.Default.Close, contentDescription = "Clear", tint = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    },
                    singleLine = true,
                    modifier = Modifier.weight(1f).testTag("inventory_search_input"),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = LuxuryGold,
                        unfocusedBorderColor = MaterialTheme.colorScheme.outline,
                        focusedTextColor = MaterialTheme.colorScheme.onSurface,
                        unfocusedTextColor = MaterialTheme.colorScheme.onSurface,
                        focusedContainerColor = MaterialTheme.colorScheme.surface,
                        unfocusedContainerColor = MaterialTheme.colorScheme.surface
                    ),
                    shape = RoundedCornerShape(10.dp)
                )

                // CSV Export Action Button
                IconButton(
                    onClick = { showCsvExportDialog = true },
                    modifier = Modifier
                        .size(48.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(MaterialTheme.colorScheme.surface)
                        .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(10.dp))
                        .testTag("export_inventory_csv_button")
                ) {
                    Icon(imageVector = Icons.Default.FileDownload, contentDescription = "Export CSV", tint = LuxuryGold)
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            // 4 Primary Categories Filter Chips: ALL, RESIDENTIAL, COMMERCIAL, LEASING, OUTRIGHT
            LazyRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                item {
                    FilterChip(
                        selected = selectedCategory == null,
                        onClick = { selectedCategory = null },
                        label = { Text("ALL (${properties.size})") },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = LuxuryGold,
                            selectedLabelColor = MidnightNavyDark,
                            containerColor = MidnightNavyCard,
                            labelColor = CleanWhite
                        )
                    )
                }

                items(PropertyCategory.values()) { cat ->
                    val count = properties.count { it.category == cat }
                    FilterChip(
                        selected = selectedCategory == cat,
                        onClick = { selectedCategory = cat },
                        label = { Text("${cat.name} ($count)") },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = LuxuryGold,
                            selectedLabelColor = MidnightNavyDark,
                            containerColor = MidnightNavyCard,
                            labelColor = CleanWhite
                        )
                    )
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            // Property Inventory List
            if (filteredProperties.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f),
                    contentAlignment = Alignment.Center
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(imageVector = Icons.Default.Apartment, contentDescription = null, tint = MutedText, modifier = Modifier.size(54.dp))
                        Spacer(modifier = Modifier.height(10.dp))
                        Text("No properties match your filter", color = CleanWhite, style = MaterialTheme.typography.titleMedium)
                        Text("Try selecting another category or add new inventory.", color = MutedText, style = MaterialTheme.typography.bodySmall)
                    }
                }
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    contentPadding = PaddingValues(bottom = 90.dp)
                ) {
                    items(filteredProperties, key = { it.id }) { property ->
                        PropertyCard(
                            property = property,
                            canViewUnmasked = currentUser?.role == UserRole.ADMIN || currentUser?.canViewUnmaskedContacts == true,
                            onClick = { selectedPropertyForDetail = property }
                        )
                    }
                }
            }
        }

        // Add Property FAB
        FloatingActionButton(
            onClick = { showAddDialog = true },
            containerColor = LuxuryGold,
            contentColor = MidnightNavyDark,
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(end = 20.dp, bottom = 84.dp)
                .testTag("add_property_fab")
        ) {
            Icon(imageVector = Icons.Default.Add, contentDescription = "Add Property")
        }
    }

    // Add Property Dialog (With Duplicate Detection)
    if (showAddDialog) {
        AddEditPropertyDialog(
            agents = activeAgents,
            onDismiss = { showAddDialog = false },
            onSave = { newProp ->
                viewModel.addProperty(
                    property = newProp,
                    onSuccess = { showAddDialog = false },
                    onDuplicate = { existing ->
                        // Dialog inside handles duplicate alert
                    }
                )
            },
            viewModel = viewModel
        )
    }

    // Property Details Sheet
    selectedPropertyForDetail?.let { prop ->
        PropertyDetailDialog(
            property = prop,
            canViewUnmasked = currentUser?.role == UserRole.ADMIN || currentUser?.canViewUnmaskedContacts == true,
            onDismiss = { selectedPropertyForDetail = null },
            onStatusChange = { newStatus ->
                viewModel.updatePropertyAvailability(prop.id, newStatus)
                selectedPropertyForDetail = prop.copy(availabilityStatus = newStatus)
            }
        )
    }

    // CSV Export Dialog Viewer
    if (showCsvExportDialog) {
        val csvData = viewModel.repository.generateInventoryCsv(properties)
        AlertDialog(
            onDismissRequest = { showCsvExportDialog = false },
            title = {
                Text("Export Inventory to CSV / Excel", color = LuxuryGold, fontWeight = FontWeight.Bold)
            },
            text = {
                Column {
                    Text(
                        text = "Bombay Nest Realities Property Records (${properties.size} properties formatted for CRM/Excel export):",
                        style = MaterialTheme.typography.bodySmall,
                        color = CleanWhite
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    OutlinedTextField(
                        value = csvData,
                        onValueChange = {},
                        readOnly = true,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(200.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedTextColor = CleanWhite,
                            unfocusedTextColor = CleanWhite
                        )
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = { showCsvExportDialog = false },
                    colors = ButtonDefaults.buttonColors(containerColor = LuxuryGold)
                ) {
                    Text("Close Export", color = MidnightNavyDark, fontWeight = FontWeight.Bold)
                }
            },
            containerColor = MidnightNavyCard
        )
    }
}

@Composable
fun PropertyCard(
    property: Property,
    canViewUnmasked: Boolean,
    onClick: () -> Unit
) {
    Card(
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() }
            .testTag("property_card_${property.id}")
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                PropertyCategoryChip(category = property.category)

                Surface(
                    color = when (property.availabilityStatus) {
                        PropertyAvailability.AVAILABLE -> SuccessGreen.copy(alpha = 0.15f)
                        PropertyAvailability.UNDER_OFFER -> Color(0xFFFF9800).copy(alpha = 0.15f)
                        PropertyAvailability.RENTED, PropertyAvailability.SOLD -> InfoBlue.copy(alpha = 0.15f)
                        PropertyAvailability.ARCHIVED -> AlertRed.copy(alpha = 0.15f)
                    },
                    shape = RoundedCornerShape(6.dp)
                ) {
                    Text(
                        text = property.availabilityStatus.name.replace("_", " "),
                        color = when (property.availabilityStatus) {
                            PropertyAvailability.AVAILABLE -> SuccessGreen
                            PropertyAvailability.UNDER_OFFER -> Color(0xFFFF9800)
                            PropertyAvailability.RENTED, PropertyAvailability.SOLD -> InfoBlue
                            PropertyAvailability.ARCHIVED -> AlertRed
                        },
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                    )
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            Text(
                text = property.title,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )

            Text(
                text = "${property.exactBuildingName}, ${property.location}",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            Spacer(modifier = Modifier.height(6.dp))

            // Specs Row
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = "${property.configuration} • ${property.carpetAreaSqFt.toInt()} sqft carpet",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = property.floor,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            Spacer(modifier = Modifier.height(8.dp))

            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f))

            Spacer(modifier = Modifier.height(8.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = if (property.category == PropertyCategory.LEASING) "Rent" else "Price",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Text(
                        text = formatInr(property.rentOrSalePrice) + (if (property.category == PropertyCategory.LEASING) "/mo" else ""),
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = LuxuryGold
                    )
                }

                Column(horizontalAlignment = Alignment.End) {
                    Text(
                        text = "Owner",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    val maskedContact = if (canViewUnmasked) property.ownerContact else "${property.ownerContact.take(7)} •••••"
                    Text(
                        text = "${property.ownerName} ($maskedContact)",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}

@Composable
fun AddEditPropertyDialog(
    agents: List<User>,
    onDismiss: () -> Unit,
    onSave: (Property) -> Unit,
    viewModel: CrmViewModel
) {
    var title by remember { mutableStateOf("") }
    var category by remember { mutableStateOf(PropertyCategory.RESIDENTIAL) }
    var propType by remember { mutableStateOf("3 BHK Luxury Apartment") }
    var location by remember { mutableStateOf("Worli") }
    var buildingName by remember { mutableStateOf("") }
    var carpetArea by remember { mutableStateOf("2100") }
    var saleableArea by remember { mutableStateOf("2900") }
    var configuration by remember { mutableStateOf("3 BHK") }
    var price by remember { mutableStateOf("150000000") }
    var deposit by remember { mutableStateOf("0") }
    var furnishing by remember { mutableStateOf("Fully Furnished") }
    var floor by remember { mutableStateOf("Higher Floor") }
    var parking by remember { mutableStateOf("2") }
    var frontage by remember { mutableStateOf("") }
    var ownerName by remember { mutableStateOf("") }
    var ownerContact by remember { mutableStateOf("+91 ") }
    var brokerName by remember { mutableStateOf("") }
    var brokerContact by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var internalRemarks by remember { mutableStateOf("") }
    var assignedAgent by remember { mutableStateOf(agents.firstOrNull()?.userId ?: "") }

    var duplicateWarning by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    Dialog(onDismissRequest = onDismiss) {
        Card(
            shape = RoundedCornerShape(20.dp),
            colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
            border = androidx.compose.foundation.BorderStroke(1.dp, LuxuryGold),
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight(0.92f)
                .testTag("add_property_dialog")
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(20.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "ADD PROPERTY INVENTORY",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = LuxuryGold
                    )
                    IconButton(onClick = onDismiss) {
                        Icon(imageVector = Icons.Default.Close, contentDescription = "Close", tint = MutedText)
                    }
                }

                duplicateWarning?.let { dup ->
                    Surface(
                        color = AlertRed.copy(alpha = 0.2f),
                        border = androidx.compose.foundation.BorderStroke(1.dp, AlertRed),
                        shape = RoundedCornerShape(8.dp),
                        modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp)
                    ) {
                        Row(modifier = Modifier.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(imageVector = Icons.Default.Warning, contentDescription = null, tint = AlertRed)
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(dup, color = AlertRed, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }

                LazyColumn(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    item {
                        OutlinedTextField(
                            value = title,
                            onValueChange = { title = it },
                            label = { Text("Property Title *") },
                            placeholder = { Text("e.g. Raheja Artesia Sea-Facing 4 BHK") },
                            modifier = Modifier.fillMaxWidth().testTag("prop_title_input"),
                            colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                        )
                    }

                    item {
                        Text("Category *", style = MaterialTheme.typography.labelSmall, color = MutedText)
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            PropertyCategory.values().forEach { cat ->
                                FilterChip(
                                    selected = category == cat,
                                    onClick = { category = cat },
                                    label = { Text(cat.name, fontSize = 10.sp) },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = LuxuryGold,
                                        selectedLabelColor = MidnightNavyDark,
                                        containerColor = MidnightNavySurface,
                                        labelColor = CleanWhite
                                    )
                                )
                            }
                        }
                    }

                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = location,
                                onValueChange = { location = it },
                                label = { Text("Location (Sub-Market) *") },
                                modifier = Modifier.weight(1f).testTag("prop_location_input"),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                            )
                            OutlinedTextField(
                                value = buildingName,
                                onValueChange = { buildingName = it },
                                label = { Text("Exact Building Name *") },
                                modifier = Modifier.weight(1f).testTag("prop_building_input"),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                            )
                        }
                    }

                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = configuration,
                                onValueChange = { configuration = it },
                                label = { Text("Configuration *") },
                                placeholder = { Text("3 BHK, 4 BHK, Bare Shell") },
                                modifier = Modifier.weight(1f),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                            )
                            OutlinedTextField(
                                value = carpetArea,
                                onValueChange = { carpetArea = it },
                                label = { Text("Carpet Area (sqft) *") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                modifier = Modifier.weight(1f),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                            )
                        }
                    }

                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = price,
                                onValueChange = { price = it },
                                label = { Text(if (category == PropertyCategory.LEASING) "Rent (₹ / month) *" else "Sale Price (₹) *") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                modifier = Modifier.weight(1f).testTag("prop_price_input"),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                            )
                            OutlinedTextField(
                                value = floor,
                                onValueChange = { floor = it },
                                label = { Text("Floor") },
                                modifier = Modifier.weight(1f),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                            )
                        }
                    }

                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = ownerName,
                                onValueChange = { ownerName = it },
                                label = { Text("Owner Name *") },
                                modifier = Modifier.weight(1f).testTag("prop_owner_name_input"),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                            )
                            OutlinedTextField(
                                value = ownerContact,
                                onValueChange = { ownerContact = it },
                                label = { Text("Owner Contact *") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                                modifier = Modifier.weight(1f).testTag("prop_owner_contact_input"),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                            )
                        }
                    }

                    item {
                        OutlinedTextField(
                            value = description,
                            onValueChange = { description = it },
                            label = { Text("Property Description") },
                            placeholder = { Text("Amenities, views, society rules, possession date") },
                            modifier = Modifier.fillMaxWidth().height(80.dp),
                            colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                        )
                    }

                    item {
                        OutlinedTextField(
                            value = internalRemarks,
                            onValueChange = { internalRemarks = it },
                            label = { Text("Internal Brokerage Remarks") },
                            placeholder = { Text("Key with caretaker, commission split details") },
                            modifier = Modifier.fillMaxWidth(),
                            colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                        )
                    }
                }

                Spacer(modifier = Modifier.height(10.dp))

                Button(
                    onClick = {
                        if (title.isBlank() || buildingName.isBlank() || ownerContact.isBlank()) {
                            duplicateWarning = "Please enter Title, Building Name, and Owner Contact."
                            return@Button
                        }
                        val agentObj = agents.firstOrNull { it.userId == assignedAgent }
                        val property = Property(
                            title = title,
                            category = category,
                            propertyType = "$configuration $propType",
                            location = location,
                            exactBuildingName = buildingName,
                            carpetAreaSqFt = carpetArea.toDoubleOrNull() ?: 2000.0,
                            saleableAreaSqFt = saleableArea.toDoubleOrNull() ?: 2800.0,
                            configuration = configuration,
                            rentOrSalePrice = price.toDoubleOrNull() ?: 100000000.0,
                            depositAmount = deposit.toDoubleOrNull() ?: 0.0,
                            furnishingStatus = furnishing,
                            floor = floor,
                            parkingSpaces = parking.toIntOrNull() ?: 2,
                            frontage = frontage,
                            ownerName = ownerName,
                            ownerContact = ownerContact,
                            brokerName = brokerName,
                            brokerContact = brokerContact,
                            description = description,
                            assignedAgentId = agentObj?.userId ?: "",
                            assignedAgentName = agentObj?.name ?: "",
                            internalRemarks = internalRemarks,
                            expectedBrokerage = (price.toDoubleOrNull() ?: 0.0) * 0.02
                        )
                        onSave(property)
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = LuxuryGold),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth().height(48.dp).testTag("save_property_button")
                ) {
                    Text("SAVE TO INVENTORY", color = MidnightNavyDark, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
fun PropertyDetailDialog(
    property: Property,
    canViewUnmasked: Boolean,
    onDismiss: () -> Unit,
    onStatusChange: (PropertyAvailability) -> Unit
) {
    Dialog(onDismissRequest = onDismiss) {
        Card(
            shape = RoundedCornerShape(20.dp),
            colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
            border = androidx.compose.foundation.BorderStroke(1.dp, LuxuryGold),
            modifier = Modifier.fillMaxWidth().fillMaxHeight(0.85f)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(20.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    PropertyCategoryChip(category = property.category)
                    IconButton(onClick = onDismiss) {
                        Icon(imageVector = Icons.Default.Close, contentDescription = "Close", tint = MutedText)
                    }
                }

                Spacer(modifier = Modifier.height(10.dp))

                Text(
                    text = property.title,
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold,
                    color = CleanWhite
                )

                Text(
                    text = "${property.exactBuildingName}, ${property.location}",
                    style = MaterialTheme.typography.bodyMedium,
                    color = LuxuryGoldLight
                )

                Spacer(modifier = Modifier.height(14.dp))

                LazyColumn(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    item {
                        Surface(
                            color = MidnightNavySurface,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column {
                                    Text("Price", style = MaterialTheme.typography.labelSmall, color = MutedText)
                                    Text(
                                        text = formatInr(property.rentOrSalePrice),
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = LuxuryGold
                                    )
                                }
                                Column {
                                    Text("Carpet Area", style = MaterialTheme.typography.labelSmall, color = MutedText)
                                    Text("${property.carpetAreaSqFt.toInt()} sqft", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold, color = CleanWhite)
                                }
                                Column {
                                    Text("Floor", style = MaterialTheme.typography.labelSmall, color = MutedText)
                                    Text(property.floor, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold, color = CleanWhite)
                                }
                            }
                        }
                    }

                    item {
                        Text("Property Description", style = MaterialTheme.typography.labelMedium, color = LuxuryGold, fontWeight = FontWeight.Bold)
                        Text(property.description, style = MaterialTheme.typography.bodySmall, color = CleanWhite.copy(alpha = 0.85f))
                    }

                    item {
                        Text("Contact & Mandate Details", style = MaterialTheme.typography.labelMedium, color = LuxuryGold, fontWeight = FontWeight.Bold)
                        val displayContact = if (canViewUnmasked) property.ownerContact else "${property.ownerContact.take(7)} ••••• (Masked)"
                        Text("Owner: ${property.ownerName} ($displayContact)", style = MaterialTheme.typography.bodySmall, color = CleanWhite)
                        if (property.brokerName.isNotBlank()) {
                            Text("Broker / Mandate: ${property.brokerName} (${property.brokerContact})", style = MaterialTheme.typography.bodySmall, color = MutedText)
                        }
                        if (property.internalRemarks.isNotBlank()) {
                            Spacer(modifier = Modifier.height(4.dp))
                            Text("Internal Remarks: ${property.internalRemarks}", style = MaterialTheme.typography.bodySmall, color = WarningAmber)
                        }
                    }

                    item {
                        Text("Update Availability Status", style = MaterialTheme.typography.labelMedium, color = LuxuryGold, fontWeight = FontWeight.Bold)
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            listOf(PropertyAvailability.AVAILABLE, PropertyAvailability.UNDER_OFFER, PropertyAvailability.RENTED, PropertyAvailability.SOLD).forEach { st ->
                                FilterChip(
                                    selected = property.availabilityStatus == st,
                                    onClick = { onStatusChange(st) },
                                    label = { Text(st.name.replace("_", " "), fontSize = 10.sp) },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = LuxuryGold,
                                        selectedLabelColor = MidnightNavyDark,
                                        containerColor = MidnightNavySurface,
                                        labelColor = CleanWhite
                                    )
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
