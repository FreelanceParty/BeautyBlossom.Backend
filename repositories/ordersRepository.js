const {orders} = require("../models/orders");

const count = (filter) => orders.countDocuments(filter);

const findPaginated = (filter, {skip, limit, withCrm = false} = {}) => {
	const query = orders.find(filter).sort({createdAt: -1}).skip(skip).limit(limit);
	return withCrm ? query.select("+crm") : query;
};

const create = (payload) => orders.create(payload);

const findById = (id) => orders.findById(id);

const findByIdempotencyKey = (idempotencyKey) => orders.findOne({idempotencyKey});

const updateById = (id, payload) => orders.findByIdAndUpdate(id, payload, {new: true});

const updateStatusById = (id, status) => {
	return orders.findByIdAndUpdate(id, {status}, {new: true, runValidators: true});
};

const removeById = (id) => orders.findByIdAndRemove(id);

const findPendingForCrm = (limit) => {
	return orders
		.find({"crm.status": "pending", "crm.nextAttemptAt": {$lte: new Date()}})
		.sort({createdAt: 1})
		.limit(limit)
		.select("_id");
};

const claimForCrm = (id, claimedUntil) => {
	return orders.findOneAndUpdate(
		{_id: id, "crm.status": "pending", "crm.nextAttemptAt": {$lte: new Date()}},
		{$inc: {"crm.attempts": 1}, $set: {"crm.nextAttemptAt": claimedUntil}},
		{new: true, timestamps: false}
	).select("+crm +source");
};

const requeueForCrm = (id) => {
	return orders.findOneAndUpdate(
		{_id: id, "crm.status": {$in: ["pending", "error"]}},
		{$set: {"crm.status": "pending", "crm.attempts": 0, "crm.nextAttemptAt": new Date()}},
		{new: true, timestamps: false}
	);
};

const findCrm = (id) => orders.findById(id).select("+crm");

const findForStatusSync = ({since, limit}) => {
	return orders
		.find({
			"crm.status":  "sent",
			"crm.orderId": {$exists: true},
			status:        {$ne: "Відправлено"},
			createdAt:     {$gte: since},
		})
		.sort({"crm.checkedAt": 1})
		.limit(limit)
		.select("+crm");
};

const updateCrmStatus = (id, {checkedAt, lastStatus, status}) => {
	const fields = {"crm.checkedAt": checkedAt};
	if (lastStatus) {
		fields["crm.lastStatus"] = lastStatus;
	}
	if (status) {
		fields.status = status;
	}
	return orders.updateOne({_id: id}, {$set: fields}, {timestamps: Boolean(status)});
};

const updateCrm = (id, fields) => orders.updateOne({_id: id}, {$set: fields}, {timestamps: false});

module.exports = {
	count,
	findPaginated,
	create,
	findById,
	findByIdempotencyKey,
	updateById,
	updateStatusById,
	removeById,
	findPendingForCrm,
	claimForCrm,
	requeueForCrm,
	findCrm,
	updateCrm,
	findForStatusSync,
	updateCrmStatus,
};
