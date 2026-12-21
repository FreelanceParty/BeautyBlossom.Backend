const {Goods} = require("../models/goods");

const SITE_ID = /^\d{1,15}$/;
const FEED_ID = /^[0-9a-f]{24}$/i;

const findBySiteOrFeedId = (id) => {
	if (SITE_ID.test(id)) {
		return Goods.findOne({id: Number(id)}).select("id name").lean();
	}
	return FEED_ID.test(id) ? Goods.findById(id).select("id name").lean() : null;
};

module.exports = {findBySiteOrFeedId};
