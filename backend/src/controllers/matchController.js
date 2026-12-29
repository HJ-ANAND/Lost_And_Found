const Match = require("../models/matchModel");
const Notification = require("../models/notificationModel");
const ItemReport = require("../models/itemModel");

// @desc    Get matches for a specific user's items
// @route   GET /api/matches/:userId
// @access  Public
const getUserMatches = async (req, res) => {
  const { userId } = req.params;

  try {
    const userItems = await ItemReport.find({ userId }).select("_id").lean();
    const itemIds = userItems.map((item) => item._id);

    if (itemIds.length === 0) {
      return res.json([]);
    }

    const matches = await Match.find({
      $or: [
        { lostItemId: { $in: itemIds } },
        { foundItemId: { $in: itemIds } },
      ],
    })
      .populate("lostItemId")
      .populate("foundItemId")
      .sort({ createdAt: -1, score: -1 })
      .lean();

    res.json(matches.filter((match) => match.lostItemId && match.foundItemId));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update match status (accepted/rejected)
// @route   PATCH /api/matches/:matchId
// @access  Public
const updateMatchStatus = async (req, res) => {
  const { matchId } = req.params;
  const { status } = req.body;

  if (!["pending", "accepted", "rejected"].includes(status)) {
    return res.status(400).json({ message: "Invalid status" });
  }

  try {
    const match = await Match.findById(matchId)
      .populate("lostItemId")
      .populate("foundItemId");

    if (!match) {
      return res.status(404).json({ message: "Match not found" });
    }

    if (!match.lostItemId || !match.foundItemId) {
      return res
        .status(404)
        .json({ message: "The items for this match are no longer available" });
    }

    match.status = status;
    await match.save();

    // If accepted, notify the FOUND user that the LOST user confirmed it
    if (status === "accepted") {
      await Notification.create({
        userId: match.foundItemId.userId,
        message: `User confirmed they lost the item you found: ${match.foundItemId.title}. You can now coordinate recovery!`,
        type: "status_update",
        relatedId: match._id,
      });
    }

    res.json(match);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getUserMatches,
  updateMatchStatus,
};
