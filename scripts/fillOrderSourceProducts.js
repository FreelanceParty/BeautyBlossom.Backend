require("dotenv").config();
const mongoose = require("mongoose");

const findSourceProduct = require("../services/orders/findSourceProduct");

const {APP_ENV, DB_HOST} = process.env;
const isApply = process.argv.includes("--apply");

const run = async () => {
	await mongoose.connect(APP_ENV === "local" ? "mongodb://127.0.0.1:27017/beauty" : DB_HOST);
	const orders = mongoose.connection.collection("orders");
	const found = await orders.find({
		"source.productId": {$exists: false},
		$or:                [{"source.utmContent": {$exists: true}}, {"source.landingProductId": {$exists: true}}],
	}).project({orderNumber: 1, source: 1}).sort({createdAt: 1}).toArray();

	let filled = 0;
	for (const {_id, orderNumber, source} of found) {
		const {productId, productName} = await findSourceProduct(source);
		if (!productId) {
			console.log(`${orderNumber}: товар не знайдено (${source.landingProductId || source.utmContent})`);
			continue;
		}
		console.log(`${orderNumber}: ${productId} ${productName}`);
		if (isApply) {
			await orders.updateOne(
				{_id, "source.productId": {$exists: false}},
				{$set: {"source.productId": productId, "source.productName": productName}}
			);
		}
		filled++;
	}

	console.log(`Замовлень: ${found.length}, з товаром: ${filled}. ${isApply ? "Записано." : "Пробний запуск, для запису додайте --apply."}`);
};

run()
	.then(() => process.exit(0))
	.catch((e) => {
		console.error(e.message);
		process.exit(1);
	});
