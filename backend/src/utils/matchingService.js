const stringSimilarity = require("string-similarity");
const ItemReport = require("../models/itemModel");
const Match = require("../models/matchModel");
const Notification = require("../models/notificationModel");
const { getUserEmail } = require("./clerkClient");
const { sendMatchEmail } = require("./emailService");

const MATCH_THRESHOLD = 0.7;
const SCORE_WEIGHTS = {
  category: 0.2,
  text: 0.4,
  color: 0.15,
  location: 0.15,
  brand: 0.1,
};

const normalize = (value) => (value || "").trim().toLowerCase();

const normalizeItemText = (value) =>
  normalize(value).replace(/\b(lost|found)\b/g, " ").replace(/\s+/g, " ").trim();

const calculateTextSimilarity = (reportA, reportB) => {
  const textsA = [reportA.title, reportA.description].map(normalizeItemText).filter(Boolean);
  const textsB = [reportB.title, reportB.description].map(normalizeItemText).filter(Boolean);

  if (!textsA.length || !textsB.length) return null;

  let bestSimilarity = 0;
  for (const textA of textsA) {
    for (const textB of textsB) {
      bestSimilarity = Math.max(
        bestSimilarity,
        stringSimilarity.compareTwoStrings(textA, textB)
      );
    }
  }

  return bestSimilarity;
};

/**
 * Calculates a match score between two items
 * @param {Object} reportA - The new report
 * @param {Object} reportB - An existing report from DB
 * @returns {Number} Score from 0 to 1
 */
const calculateScore = (reportA, reportB) => {
  let weightedScore = 0;
  let availableWeight = 0;
  const addSignal = (similarity, weight) => {
    weightedScore += similarity * weight;
    availableWeight += weight;
  };

  const categoryA = normalize(reportA.extractedDetails?.category);
  const categoryB = normalize(reportB.extractedDetails?.category);
  if (categoryA && categoryB) {
    addSignal(stringSimilarity.compareTwoStrings(categoryA, categoryB), SCORE_WEIGHTS.category);
  }

  const textSimilarity = calculateTextSimilarity(reportA, reportB);
  if (textSimilarity !== null) {
    addSignal(textSimilarity, SCORE_WEIGHTS.text);
  }

  const colorA = normalize(reportA.extractedDetails?.color);
  const colorB = normalize(reportB.extractedDetails?.color);
  if (colorA && colorB) {
    addSignal(stringSimilarity.compareTwoStrings(colorA, colorB), SCORE_WEIGHTS.color);
  }

  const locationA = normalize(reportA.location);
  const locationB = normalize(reportB.location);
  if (locationA && locationB) {
    addSignal(stringSimilarity.compareTwoStrings(locationA, locationB), SCORE_WEIGHTS.location);
  }

  const brandA = normalize(reportA.extractedDetails?.brand);
  const brandB = normalize(reportB.extractedDetails?.brand);
  if (brandA && brandB) {
    addSignal(stringSimilarity.compareTwoStrings(brandA, brandB), SCORE_WEIGHTS.brand);
  }

  return availableWeight ? weightedScore / availableWeight : 0;
};

/**
 * Finds matches for a newly created report
 * @param {Object} newReport - The item report object
 */
const findMatches = async (newReport) => {
  try {
    const targetType = newReport.type === "lost" ? "found" : "lost";

    const candidates = await ItemReport.find({
      type: targetType,
      userId: { $ne: newReport.userId },
      status: "active",
    }).lean();

    for (const candidate of candidates) {
      const score = calculateScore(newReport, candidate);

      if (score >= MATCH_THRESHOLD) {
        // 1. Find or Create the Match
        const lostId = newReport.type === "lost" ? newReport._id : candidate._id;
        const foundId = newReport.type === "found" ? newReport._id : candidate._id;

        let match = await Match.findOne({ lostItemId: lostId, foundItemId: foundId });
        if (!match) {
          match = await Match.create({
            lostItemId: lostId,
            foundItemId: foundId,
            score: score,
            status: "pending",
          });
        }

        // 2. Ensure Notifications exist for both users for this match
        const usersToNotify = [
          {
            userId: newReport.userId,
            itemTitle: newReport.title,
            itemType: newReport.type,
            matchedItemTitle: candidate.title,
            isReporter: true,
          },
          {
            userId: candidate.userId,
            itemTitle: candidate.title,
            itemType: candidate.type,
            matchedItemTitle: newReport.title,
            isReporter: false,
          },
        ];

        for (const entry of usersToNotify) {
          const existingNotif = await Notification.findOne({
            userId: entry.userId,
            relatedId: match._id,
            type: "match_found"
          });

          if (!existingNotif) {
            const message = entry.itemType === "lost"
              ? `A found item reported by another user ("${entry.matchedItemTitle}") may match your lost item "${entry.itemTitle}". Review the potential match.`
              : `Your found item "${entry.itemTitle}" may match a lost item reported by another user ("${entry.matchedItemTitle}"). Review the potential match.`;

            await Notification.create({
              userId: entry.userId,
              message,
              type: "match_found",
              relatedId: match._id,
            });

            getUserEmail(entry.userId).then(email => {
              if (email) {
                const reportObj = typeof newReport.toObject === 'function' ? newReport.toObject() : newReport;
                const itemDetails = entry.isReporter ? reportObj : candidate;
                const matchDetails = entry.isReporter ? candidate : reportObj;
                sendMatchEmail(email, itemDetails, { ...matchDetails, score });
              }
            }).catch(err => console.error("Email processing error:", err));
          }
        }
      }
    }

    return true;
  } catch (error) {
    console.error("Match Service Error:", error);
    return false;
  }
};

/**
 * Performs a deep scan of all active items for a user to find matches
 * @param {String} userId 
 */
const syncUserMatches = async (userId) => {
  try {
    const activeItems = await ItemReport.find({ userId, status: "active" });
    for (const item of activeItems) {
      await findMatches(item);
    }
    return true;
  } catch (error) {
    console.error("Sync Error:", error);
    return false;
  }
};

module.exports = { findMatches, syncUserMatches, calculateScore };
