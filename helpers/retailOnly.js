const WHOLESALE_CABINETS = ["opt", "drop"];

const isWholesaleViewer = (user) => {
	if (!user || user.isAdmin) return false;
	const cabinet = user.activeCabinet || (user.optUser ? "opt" : user.dropUser ? "drop" : "retail");
	return WHOLESALE_CABINETS.includes(cabinet);
};

const hideRetailOnly = (req, query) => {
	if (isWholesaleViewer(req.user)) {
		query.$and = [...(query.$and || []), {christmasGlow: {$ne: true}}];
	}
	return query;
};

module.exports = {
	isWholesaleViewer,
	hideRetailOnly,
};
