const {Counter} = require("../models/counter");

const increment = (name) => Counter.findOneAndUpdate(
	{_id: name},
	{$inc: {seq: 1}},
	{new: true, upsert: true}
);

const next = async (name) => {
	try {
		return (await increment(name)).seq;
	} catch (e) {
		if (e.code !== 11000) {
			throw e;
		}
		return (await increment(name)).seq;
	}
};

module.exports = {next};
