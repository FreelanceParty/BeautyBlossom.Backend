const {Goods} = require("../models/goods");

const FIELDS = "id name";
const MAX_TIME_MS = 2000;
const SITE_ID = /^\d{1,15}$/;
const FEED_ID = /^[0-9a-f]{24}$/i;

const findBySiteOrFeedId = (id) => {
	if (SITE_ID.test(id)) {
		return Goods.findOne({id: Number(id)}).select(FIELDS).maxTimeMS(MAX_TIME_MS).lean();
	}
	return FEED_ID.test(id) ? Goods.findById(id).select(FIELDS).maxTimeMS(MAX_TIME_MS).lean() : null;
};

module.exports = {findBySiteOrFeedId};
