import {
  JOB_TEMPLATES,
  PRINT_SIZES,
} from "../studio-jobs";
import type {
  ExtractedField,
  ParsedSmartNote,
  PaymentMethodType,
  MemorialDetails,
} from "./types";
import {
  normalizeCurrency,
  normalizeDate,
  normalizeIndicDigits,
  normalizePhoneNumber,
  normalizePrintSize,
} from "./normalizer";

/**
 * Intelligent multilingual parser for shorthand studio notes, counter slips,
 * pasted WhatsApp transcripts, and OCR text in Gujarati, Hindi, English, and mixed script.
 */
export function parseSmartNote(rawText: string, referenceDate = new Date()): ParsedSmartNote {
  const cleanRaw = rawText || "";
  const lines = cleanRaw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const fullText = cleanRaw;
  const indicConverted = normalizeIndicDigits(fullText);

  const ambiguities: string[] = [];
  const inferences: string[] = [];
  const missing_critical_fields: string[] = [];

  // ==========================================
  // 1. EXTRACT PHONE NUMBER
  // ==========================================
  let phoneField: ExtractedField<string | null> = {
    value: null,
    raw_text: "",
    confidence: "low",
  };

  // Check labeled phone first: મો, ફોન, mo, phone, ph, mobile
  const labeledPhoneRegex =
    /(?:મો(?:બાઇલ)?|ફોન|mo(?:b(?:ile)?)?|ph(?:one)?|m)\s*[:.-]?[ \t]*([0-9 \t-]{10,18})/i;
  const labeledMatch = indicConverted.match(labeledPhoneRegex);

  if (labeledMatch) {
    const norm = normalizePhoneNumber(labeledMatch[1]);
    phoneField = {
      value: norm.normalized || null,
      raw_text: labeledMatch[0],
      confidence: norm.valid ? "high" : "ambiguous",
      reason: norm.valid ? "Explicitly labeled mobile number" : norm.warning,
    };
    if (norm.warning) ambiguities.push(`Phone warning: ${norm.warning}`);
  } else {
    // Unlabeled 10-digit match
    const anyPhoneRegex = /(?:\+91[\s-]?)?([6-9]\d{9})\b/;
    const generalMatch = indicConverted.match(anyPhoneRegex);
    if (generalMatch) {
      const norm = normalizePhoneNumber(generalMatch[1]);
      phoneField = {
        value: norm.normalized,
        raw_text: generalMatch[0],
        confidence: norm.valid ? "medium" : "ambiguous",
        reason: "Detected 10-digit Indian mobile pattern without explicit label",
      };
      inferences.push(`Inferred phone ${norm.normalized} from unlabelled numeric string`);
    } else {
      missing_critical_fields.push("Customer phone number is missing");
    }
  }

  // ==========================================
  // 2. EXTRACT CUSTOMER NAME
  // ==========================================
  let nameField: ExtractedField<string | null> = {
    value: null,
    raw_text: "",
    confidence: "low",
  };

  const nameMarkerRegex =
    /(?:નામ|ગ્રાહક|શ્રી|cust(?:omer)?|name|client)\s*[:.-]?\s*([^\n,;]+)/i;
  const nameMatch = fullText.match(nameMarkerRegex);

  if (nameMatch) {
    const rawVal = nameMatch[1].trim();
    // Clean trailing phone/size if captured
    const cleaned = rawVal.replace(/(?:મો|ફોન|ph|phone|\d{10}).*$/i, "").trim();
    nameField = {
      value: cleaned || null,
      raw_text: nameMatch[0],
      confidence: cleaned ? "high" : "low",
      reason: "Matched customer name label",
    };
  } else {
    // Heuristic: Check first line if it's short and contains letters, not purely numbers or commands
    const firstLine = lines[0] || "";
    const isSizeOrNumber = /\b\d{1,2}\s*[xX*×]\s*\d{1,2}\b|\b\d{10}\b|₹|\b(total|adv|bal|કાલે|આજે)\b/i.test(firstLine);
    if (firstLine && !isSizeOrNumber && firstLine.length < 40) {
      nameField = {
        value: firstLine.trim(),
        raw_text: firstLine,
        confidence: "medium",
        reason: "Inferred from opening line of note",
      };
      inferences.push(`Inferred customer name "${firstLine.trim()}" from opening line`);
    } else {
      missing_critical_fields.push("Customer name not clearly identified");
    }
  }

  // ==========================================
  // 3. EXTRACT TEMPLATE & PHOTO TYPE
  // ==========================================
  let templateType = "photo_frame"; // fallback default
  let photoType = "Photo Frame";
  let templateConfidence: ExtractedField<string>["confidence"] = "medium";
  let templateReason = "Defaulting to photo framing based on common walk-in intake";
  let matchedKeyword = "";

  const lower = fullText.toLowerCase();

  if (
    lower.includes("સ્વ.") ||
    lower.includes("સ્વર્ગસ્થ") ||
    lower.includes("શ્રદ્ધાંજલિ") ||
    lower.includes("તિથિ") ||
    lower.includes("ઓમ શાંતિ") ||
    lower.includes("memorial") ||
    lower.includes("shradhanjali")
  ) {
    templateType = "memorial_portrait";
    photoType = "Memorial Portrait";
    templateConfidence = "high";
    matchedKeyword = "Memorial / Shradhanjali marker";
    templateReason = "Detected memorial remembrance terms";
  } else if (
    lower.includes("જૂનો ફોટો") ||
    lower.includes("રીપેર") ||
    lower.includes("restoration") ||
    lower.includes("restore") ||
    lower.includes("old photo") ||
    lower.includes("vintage repair")
  ) {
    templateType = "photo_restoration";
    photoType = "Photo Restoration";
    templateConfidence = "high";
    matchedKeyword = "Restoration keyword";
    templateReason = "Detected old photo restoration / damage repair instruction";
  } else if (
    lower.includes("પાસપોર્ટ") ||
    lower.includes("passport") ||
    lower.includes("visa photo") ||
    lower.includes("stamp size") ||
    indicConverted.includes("35x45")
  ) {
    templateType = "passport_photos";
    photoType = "Passport Photos";
    templateConfidence = "high";
    matchedKeyword = "Passport keyword";
    templateReason = "Detected passport / visa identification photos";
  } else if (
    lower.includes("એક્રેલિક") ||
    lower.includes("કેનવાસ") ||
    lower.includes("acrylic") ||
    lower.includes("canvas") ||
    lower.includes("translight") ||
    lower.includes("led frame") ||
    lower.includes("લાઈટ ફ્રેમ")
  ) {
    templateType = "acrylic_canvas_led";
    photoType = "Acrylic / Canvas / LED";
    templateConfidence = "high";
    matchedKeyword = "Acrylic / Canvas / LED material";
    templateReason = "Detected acrylic standoff or LED backlit presentation";
  } else if (
    lower.includes("આલ્બમ") ||
    lower.includes("album") ||
    lower.includes("photobook") ||
    lower.includes("flush mount")
  ) {
    templateType = "album";
    photoType = "Flush-Mount Album";
    templateConfidence = "high";
    matchedKeyword = "Album keyword";
    templateReason = "Detected bound photo album / flush-mount book";
  } else if (
    lower.includes("મગ") ||
    lower.includes("mug") ||
    lower.includes("gift") ||
    lower.includes("કિચેન") ||
    lower.includes("t-shirt") ||
    lower.includes("ટી શર્ટ")
  ) {
    templateType = "personalized_gift";
    photoType = "Personalized Gift";
    templateConfidence = "high";
    matchedKeyword = "Gift keyword";
    templateReason = "Detected personalized photo gift / sublimation item";
  } else if (
    lower.includes("બેબી શૂટ") ||
    lower.includes("મેટરનિટી") ||
    lower.includes("shoot") ||
    lower.includes("શૂટ") ||
    lower.includes("session")
  ) {
    templateType = "photoshoot";
    photoType = "Photoshoot";
    templateConfidence = "high";
    matchedKeyword = "Photoshoot keyword";
    templateReason = "Detected studio / outdoor photoshoot appointment";
  } else if (
    lower.includes("લગ્ન") ||
    lower.includes("સગાઈ") ||
    lower.includes("wedding") ||
    lower.includes("reception")
  ) {
    templateType = "wedding_event";
    photoType = "Wedding & Event Production";
    templateConfidence = "high";
    matchedKeyword = "Wedding keyword";
    templateReason = "Detected wedding / family function coverage";
  } else if (
    lower.includes("એડિટ") ||
    lower.includes("editing") ||
    lower.includes("retouch") ||
    lower.includes("રીટચિંગ")
  ) {
    templateType = "photo_editing";
    photoType = "Photo Editing";
    templateConfidence = "medium";
    matchedKeyword = "Editing keyword";
    templateReason = "Detected retouching / editing only request";
  }

  // ==========================================
  // 4. EXTRACT PRINT SIZE
  // ==========================================
  const sizeNorm = normalizePrintSize(fullText);
  let sizeConfidence: ExtractedField<string>["confidence"] = sizeNorm.matched ? "high" : "low";
  let sizeReason = sizeNorm.matched
    ? `Recognized standard size: ${sizeNorm.normalized}`
    : "No standard size recognized; defaulted to 12×18 standard studio frame";

  if (!sizeNorm.matched && templateType !== "passport_photos" && templateType !== "personalized_gift") {
    inferences.push("Inferred standard size 12×18 as no size dimension was found");
  }

  // ==========================================
  // 5. EXTRACT QUANTITY / PHOTO COUNT
  // ==========================================
  let quantity = 1;
  let quantityConfidence: ExtractedField<number>["confidence"] = "medium";
  let quantityRaw = "1";

  // Check patterns like: 2 copies, ૨ કોપી, 2 prints, ૨ નંગ, qty: 3, ૮ ફોટા
  const qtyMatch = indicConverted.match(
    /(\d+)\s*(?:નંગ|કોપી|પ્રિન્ટ|ફોટા|copies|prints|qty|pcs|piece)/i
  );
  if (qtyMatch) {
    quantity = Math.max(1, parseInt(qtyMatch[1], 10));
    quantityConfidence = "high";
    quantityRaw = qtyMatch[0];
  } else if (templateType === "passport_photos") {
    // Default passport quantity is 8
    quantity = 8;
    quantityConfidence = "medium";
    quantityRaw = "8 (standard passport sheet)";
    inferences.push("Defaulted passport quantity to 8 copies per standard sheet");
  }

  // ==========================================
  // 6. EXTRACT FRAME MATERIAL & FINISH
  // ==========================================
  let frameMaterial: string | null = null;
  let glassType: string | null = null;
  let paperFinish: string | null = null;

  if (lower.includes("સાગ") || lower.includes("teak")) {
    frameMaterial = "Raw Teak Wood";
  } else if (lower.includes("રોઝવુડ") || lower.includes("rosewood")) {
    frameMaterial = "Polished Rosewood";
  } else if (lower.includes("ગોલ્ડ") || lower.includes("gold foil")) {
    frameMaterial = "Gold Foil Classic";
  } else if (lower.includes("ફાઈબર") || lower.includes("fiber")) {
    frameMaterial = "Minimal Fiber Black";
  } else if (templateType === "photo_frame") {
    frameMaterial = "Handcrafted Teak Frame";
    inferences.push("Inferred Handcrafted Teak Frame for standard framing order");
  }

  if (lower.includes("મેટ") || lower.includes("anti-reflective") || lower.includes("non-reflective")) {
    glassType = "Anti-Reflective Matting";
  } else if (lower.includes("ક્લિયર") || lower.includes("float glass") || lower.includes("કાચ")) {
    glassType = "Clear Float Glass";
  }

  if (lower.includes("મેટાલિક") || lower.includes("metallic")) {
    paperFinish = "Metallic Gloss";
  } else if (lower.includes("સિલ્ક") || lower.includes("silk") || lower.includes("lustre") || lower.includes("લસ્ટર")) {
    paperFinish = "Silk Velvet Lustre";
  }

  // ==========================================
  // 7. FINANCIAL AMOUNTS & PAYMENT METHOD
  // ==========================================
  let totalAmount: number | null = null;
  let totalRaw = "";
  let totalConfidence: ExtractedField<number | null>["confidence"] = "low";

  let amountReceived: number | null = null;
  let receivedRaw = "";
  let receivedConfidence: ExtractedField<number | null>["confidence"] = "low";

  let remainingBalance: number | null = null;
  let balanceRaw = "";
  let balanceConfidence: ExtractedField<number | null>["confidence"] = "low";

  // Total patterns: કુલ, કુલ રકમ, ટોટલ, total, rate, amt, રૂ., ₹
  const totalRegex =
    /(?:કુલ(?:\s*રકમ)?|ટોટલ|total(?:\s*amount)?|amt|charge|rate)\s*[:.-]?\s*(?:₹|રૂ\.?)?\s*([0-9kK.]+)/i;
  const totalMatch = indicConverted.match(totalRegex);
  if (totalMatch) {
    totalAmount = normalizeCurrency(totalMatch[1]);
    totalRaw = totalMatch[0];
    totalConfidence = "high";
  }

  // Received / Advance patterns: જમા, જમા રકમ, એડવાન્સ, આપ્યા, adv, advance, recd, paid, deposit
  const recRegex =
    /(?:જમા(?:\s*રકમ)?|એડવાન્સ|આપ્યા|adv(?:ance)?|rec(?:d|eived)?|paid|deposit)\s*[:.-]?\s*(?:₹|રૂ\.?)?\s*([0-9kK.]+)/i;
  const recMatch = indicConverted.match(recRegex);
  if (recMatch) {
    amountReceived = normalizeCurrency(recMatch[1]);
    receivedRaw = recMatch[0];
    receivedConfidence = "high";
  }

  // Balance patterns: બાકી, બાકી રકમ, bal, balance, due
  const balRegex =
    /(?:બાકી(?: રકમ)?|bal(?:ance)?|due)\s*[:.-]?\s*(?:₹|રૂ\.?)?\s*([0-9kK.]+)/i;
  const balMatch = indicConverted.match(balRegex);
  if (balMatch) {
    remainingBalance = normalizeCurrency(balMatch[1]);
    balanceRaw = balMatch[0];
    balanceConfidence = "high";
  }

  // Fallback financial inference:
  // If we have total and received, but no balance:
  if (totalAmount !== null && amountReceived !== null && remainingBalance === null) {
    remainingBalance = Math.max(0, totalAmount - amountReceived);
    balanceConfidence = "medium";
    balanceRaw = `Inferred: ${totalAmount} - ${amountReceived} = ${remainingBalance}`;
    inferences.push(`Calculated remaining balance ₹${remainingBalance} (Total ₹${totalAmount} - Received ₹${amountReceived})`);
  } else if (totalAmount !== null && remainingBalance !== null && amountReceived === null) {
    // If we have total and balance, infer received:
    amountReceived = Math.max(0, totalAmount - remainingBalance);
    receivedConfidence = "medium";
    receivedRaw = `Inferred: ${totalAmount} - ${remainingBalance} = ${amountReceived}`;
    inferences.push(`Inferred advance received ₹${amountReceived} (Total ₹${totalAmount} - Balance ₹${remainingBalance})`);
  }

  // Sanity check: Total should not be strictly less than received
  if (totalAmount !== null && amountReceived !== null && totalAmount < amountReceived) {
    ambiguities.push(`Financial mismatch: total (₹${totalAmount}) is less than advance received (₹${amountReceived})`);
  }

  // Payment method: cash, upi, card, bank_transfer
  let paymentMethod: PaymentMethodType = "unspecified";
  let paymentMethodConfidence: ExtractedField<PaymentMethodType>["confidence"] = "low";
  let paymentMethodRaw = "";

  if (
    lower.includes("રોકડા") ||
    lower.includes("રોકડ") ||
    lower.includes("cash")
  ) {
    paymentMethod = "cash";
    paymentMethodConfidence = "high";
    paymentMethodRaw = "Cash / રોકડા";
  } else if (
    lower.includes("યુપીઆઈ") ||
    lower.includes("upi") ||
    lower.includes("gpay") ||
    lower.includes("phonepe") ||
    lower.includes("paytm") ||
    lower.includes("google pay")
  ) {
    paymentMethod = "upi";
    paymentMethodConfidence = "high";
    paymentMethodRaw = "UPI / Online";
  } else if (lower.includes("ચેક") || lower.includes("cheque")) {
    paymentMethod = "bank_transfer";
    paymentMethodConfidence = "high";
    paymentMethodRaw = "Cheque";
  }

  // ==========================================
  // 8. DATES & TIME
  // ==========================================
  let dueOnField: ExtractedField<string | null> = {
    value: null,
    raw_text: "",
    confidence: "low",
  };

  const dueNormalized = normalizeDate(fullText, referenceDate);
  if (dueNormalized.date) {
    dueOnField = {
      value: dueNormalized.date,
      raw_text: fullText,
      confidence: "high",
      reason: "Matched target delivery/due date keyword",
    };
  } else {
    // Default estimated turnaround based on template
    const template = JOB_TEMPLATES.find((t) => t.id === templateType) || JOB_TEMPLATES[0];
    const est = new Date(referenceDate);
    est.setDate(est.getDate() + template.estimatedDays);
    const dateStr = `${est.getFullYear()}-${String(est.getMonth() + 1).padStart(2, "0")}-${String(est.getDate()).padStart(2, "0")}`;
    dueOnField = {
      value: dateStr,
      raw_text: `Template standard: +${template.estimatedDays} days`,
      confidence: "medium",
      reason: `Defaulted to template turnaround (${template.estimatedDays} days)`,
    };
    inferences.push(`Defaulted due date to ${dateStr} based on ${template.name} standard turnaround`);
  }

  // Time detection: e.g. 5 PM, 17:00, સાંજે ૫, સવારે ૧૧
  let dueTimeField: ExtractedField<string | null> = {
    value: "18:00",
    raw_text: "18:00 (Standard studio evening)",
    confidence: "low",
  };

  const timeMatch = indicConverted.match(/(?:સાંજે|સવારે|બપોરે|at)?\s*(\d{1,2})\s*(?:વાગ્યે|am|pm|:(\d{2}))/i);
  if (timeMatch) {
    let hour = parseInt(timeMatch[1], 10);
    const isEvening = lower.includes("સાંજે") || lower.includes("pm");
    if (isEvening && hour < 12) hour += 12;
    const minute = timeMatch[2] || "00";
    const formattedTime = `${String(hour).padStart(2, "0")}:${minute}`;
    dueTimeField = {
      value: formattedTime,
      raw_text: timeMatch[0],
      confidence: "high",
      reason: "Extracted specific delivery time",
    };
  }

  // ==========================================
  // 9. DELIVERY / PICKUP DETAILS
  // ==========================================
  let deliveryMethod: ExtractedField<"studio_pickup" | "home_delivery" | "courier"> = {
    value: "studio_pickup",
    raw_text: "Default: Studio counter pickup",
    confidence: "medium",
  };

  if (lower.includes("ઘરે") || lower.includes("home delivery")) {
    deliveryMethod = {
      value: "home_delivery",
      raw_text: "Home Delivery",
      confidence: "high",
      reason: "Matched home delivery instruction",
    };
  } else if (lower.includes("કુરિયર") || lower.includes("courier") || lower.includes("પાર્સલ")) {
    deliveryMethod = {
      value: "courier",
      raw_text: "Courier",
      confidence: "high",
      reason: "Matched courier dispatch instruction",
    };
  } else if (lower.includes("દુકાને") || lower.includes("સ્ટુડિયો") || lower.includes("pickup") || lower.includes("રૂબરૂ")) {
    deliveryMethod = {
      value: "studio_pickup",
      raw_text: "Studio Pickup",
      confidence: "high",
      reason: "Matched studio pickup instruction",
    };
  }

  // ==========================================
  // 10. MEMORIAL DETAILS
  // ==========================================
  let memorialDetails: MemorialDetails | null = null;
  if (templateType === "memorial_portrait") {
    let memName = "";
    const memNameMatch = fullText.match(/(?:સ્વ\.|સ્વર્ગસ્થ)\s*([^\n,]+)/i);
    if (memNameMatch) {
      memName = `સ્વ. ${memNameMatch[1].trim()}`;
    } else if (nameField.value) {
      memName = `સ્વ. ${nameField.value}`;
    }

    let memTithi = "";
    const tithiMatch = fullText.match(/(?:તિથિ|તારીખ)\s*[:.-]?\s*([^\n,;]+)/i);
    if (tithiMatch) {
      memTithi = tithiMatch[1].trim();
    }

    memorialDetails = {
      name: memName,
      date: "",
      tithi: memTithi,
      details: "ઓમ શાંતિ - સદગત ના પવિત્ર આત્માને પ્રભુ ચરણોમાં શાંતિ અર્પે એવી પ્રાર્થના સહ",
    };
  }

  // ==========================================
  // 11. SPECIAL INSTRUCTIONS
  // ==========================================
  const instructionKeywords = [
    "ચેહરો નેચરલ રાખવો",
    "દાઘા દૂર કરવા",
    "રીપેર",
    "બેકગ્રાઉન્ડ",
    "કટિંગ",
    "urgent",
    "અર્જન્ટ",
    "ઓરીજનલ સાચવવું",
  ];
  const matchedInstructions: string[] = [];
  for (const kw of instructionKeywords) {
    if (fullText.includes(kw)) {
      matchedInstructions.push(kw);
    }
  }

  const specialInstructions: ExtractedField<string> = {
    value: matchedInstructions.length > 0
      ? `Studio note directives: ${matchedInstructions.join(", ")}`
      : "Standard Rajmoti identity-safe studio craftsmanship.",
    raw_text: matchedInstructions.join("; ") || "Standard processing",
    confidence: matchedInstructions.length > 0 ? "high" : "low",
  };

  return {
    customer_name: nameField,
    phone: phoneField,
    template_type: {
      value: templateType,
      raw_text: matchedKeyword || templateType,
      confidence: templateConfidence,
      reason: templateReason,
    },
    photo_type: {
      value: photoType,
      raw_text: matchedKeyword || photoType,
      confidence: templateConfidence,
    },
    requested_size: {
      value: sizeNorm.normalized,
      raw_text: sizeNorm.raw_matched,
      confidence: sizeConfidence,
      reason: sizeReason,
    },
    quantity: {
      value: quantity,
      raw_text: quantityRaw,
      confidence: quantityConfidence,
    },
    frame_material: {
      value: frameMaterial,
      raw_text: frameMaterial || "None",
      confidence: frameMaterial ? "high" : "low",
    },
    glass_type: {
      value: glassType,
      raw_text: glassType || "None",
      confidence: glassType ? "high" : "low",
    },
    paper_finish: {
      value: paperFinish,
      raw_text: paperFinish || "None",
      confidence: paperFinish ? "high" : "low",
    },
    total_amount: {
      value: totalAmount,
      raw_text: totalRaw || "Not mentioned",
      confidence: totalConfidence,
    },
    amount_received: {
      value: amountReceived,
      raw_text: receivedRaw || "Not mentioned",
      confidence: receivedConfidence,
    },
    remaining_balance: {
      value: remainingBalance,
      raw_text: balanceRaw || "Not mentioned",
      confidence: balanceConfidence,
    },
    payment_method: {
      value: paymentMethod,
      raw_text: paymentMethodRaw || "Unspecified",
      confidence: paymentMethodConfidence,
    },
    payment_verified: false, // MANDATORY: Inferred payments never become verified payments without human signoff!
    due_on: dueOnField,
    due_time: dueTimeField,
    delivery_method: deliveryMethod,
    special_instructions: specialInstructions,
    memorial_details: memorialDetails,
    ambiguities,
    inferences,
    missing_critical_fields,
  };
}
