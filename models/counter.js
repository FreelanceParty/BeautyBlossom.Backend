const {Schema, model} = require("mongoose");

const counterSchema = new Schema({
	_id: {
		type:     String,
		required: true,
	},
	seq: {
		type:    Number,
		default: 0,
	},
}, {versionKey: false});

const Counter = model("counters", counterSchema);

module.exports = {Counter};
