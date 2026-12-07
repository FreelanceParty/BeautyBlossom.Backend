const WHOLESALE_CABINETS = ["opt", "drop"];

const isWholesaleViewer = (req) => {
	const {user} = req;
	if (!user) return false;
	if (user.isAdmin && req.query.admin === "1") return false;
	const cabinet = user.activeCabinet || (user.optUser ? "opt" : user.dropUser ? "drop" : "retail");
	return WHOLESALE_CABINETS.includes(cabinet);
};

const hideRetailOnly = (req, query) => {
	if (isWholesaleViewer(req)) {
		query.$and = [...(query.$and || []), {christmasGlow: {$ne: true}}];
	}
	return query;
};

module.exports = {
	isWholesaleViewer,
	hideRetailOnly,
};
