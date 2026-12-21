const cron = require("node-cron");

const ordersRepository = require("../../repositories/ordersRepository");
const goodsRepository = require("../../repositories/goodsRepository");
const {HttpError} = require("../../helpers");
const sendTelegramMessage = require("../../helpers/telegram");
const client = require("./client");
const {toCrmOrder} = require("./orderMapper");

const NEW_SITE_STATUS = "Новий";
const CLAIM_MINUTES = 2;
const RETRY_MINUTES = [1, 2, 5, 15, 30, 60];
const ALERT_ATTEMPT = 4;
const MAX_ATTEMPTS = 30;
const BATCH_SIZE = 20;

const minutesFromNow = (minutes) => new Date(Date.now() + minutes * 60 * 1000);

let isMissingStatusReported = false;

const reportMissingStatus = async () => {
	if (isMissingStatusReported) {
		return;
	}
	isMissingStatusReported = true;
	const integrationId = await client.getIntegrationId();
	const candidates = (await client.getAllOrderStatuses())
		.filter(client.isNewOrderStatus)
		.map((status) => `${status.id} (integration_id: ${status.integration_id})`);
	await sendTelegramMessage(
		"Backend. HugeProfit",
		`Статус «${client.getNewStatusName()}» для інтеграції ${integrationId} не знайдено (потрібен загальний або цієї інтеграції), замовлення створюються зі статусом CRM за замовчуванням. Знайдені з такою назвою: ${candidates.join(", ") || "немає"}`
	);
};

const getNewStatusId = async () => {
	const statusId = (await client.getOrderStatuses()).find(client.isNewOrderStatus)?.id;
	if (!statusId) {
		await reportMissingStatus();
	}
	return statusId;
};

const isSameOrder = (crmOrder, order) =>
	crmOrder.phone === order.number && Number(crmOrder.price) === Number(order.amount);

const findCrmProductIds = async ({orderedItems}) => {
	const ids = [...new Set(orderedItems.map(({productId}) => productId))];
	const existingIds = await client.findProductIds(ids);
	const crmProductIds = new Map(existingIds.map((id) => [id, Number(id)]));

	const unmatched = orderedItems.filter(({productId, code}) => !crmProductIds.has(productId) && code);
	if (!unmatched.length) {
		return crmProductIds;
	}

	const barcodes = [...new Set(unmatched.map(({code}) => code))];
	const products = await client.findProductsByBarcodes(barcodes);
	unmatched.forEach(({productId, code}) => {
		const matches = products.filter(({barcode}) => barcode === code);
		if (matches.length === 1) {
			crmProductIds.set(productId, matches[0].id);
		}
	});
	return crmProductIds;
};

const findSourceProduct = async (source) => {
	try {
		const landing = source?.landingProductId && await goodsRepository.findBySiteOrFeedId(source.landingProductId);
		return landing || (source?.utmContent && await goodsRepository.findBySiteOrFeedId(source.utmContent)) || null;
	} catch (e) {
		console.error(e);
		return null;
	}
};

const deliver = async (order) => {
	const existing = await client.findOrder(order.orderNumber);
	if (existing) {
		if (!isSameOrder(existing, order)) {
			const error = new Error(`Номер ${order.orderNumber} у CRM уже зайнятий іншим замовленням`);
			error.isPermanent = true;
			throw error;
		}
		return existing.id;
	}

	const statusId = await getNewStatusId();
	const created = await client.createOrder(toCrmOrder(order, {
		statusId,
		crmProductIds: await findCrmProductIds(order),
		sourceProduct: await findSourceProduct(order.source),
	}));
	return created.id;
};

const handleFailure = async (order, error) => {
	const {attempts} = order.crm;
	const isFinal = Boolean(error.isPermanent) || attempts >= MAX_ATTEMPTS;

	await ordersRepository.updateCrm(order._id, {
		"crm.status":        isFinal ? "error" : "pending",
		"crm.error":         error.message,
		"crm.nextAttemptAt": minutesFromNow(RETRY_MINUTES[Math.min(attempts, RETRY_MINUTES.length) - 1]),
	});

	if (isFinal || attempts === ALERT_ATTEMPT) {
		await sendTelegramMessage(
			"Backend. services/hugeprofit/ordersSync",
			`Замовлення №${order.orderNumber} не потрапило в HugeProfit. ` +
			`${isFinal ? "Спроби припинено" : "Пробуємо далі"}.\nError: ${error.message}`
		);
	}
};

const sendOrder = async (id) => {
	if (!client.isEnabled()) {
		return;
	}

	const order = await ordersRepository.claimForCrm(id, minutesFromNow(CLAIM_MINUTES));
	if (!order) {
		return;
	}

	let crmOrderId;
	try {
		crmOrderId = await deliver(order);
	} catch (e) {
		await handleFailure(order, e);
		return;
	}

	await ordersRepository.updateCrm(order._id, {
		"crm.status":  "sent",
		"crm.orderId": crmOrderId,
		"crm.sentAt":  new Date(),
		"crm.error":   null,
		...(order.status === NEW_SITE_STATUS && {"crm.lastStatus": NEW_SITE_STATUS}),
	});
};

const resendOrder = async (id) => {
	if (!client.isEnabled()) {
		throw HttpError(409, "Інтеграцію з CRM вимкнено");
	}
	if (await ordersRepository.requeueForCrm(id)) {
		await sendOrder(id);
	}

	const order = await ordersRepository.findCrm(id);
	if (!order) {
		throw HttpError(404, "Not found");
	}
	if (!order.crm) {
		throw HttpError(409, "Замовлення створене до підключення CRM");
	}
	return order.crm;
};

const sendPendingOrders = async () => {
	const pending = await ordersRepository.findPendingForCrm(BATCH_SIZE);
	for (const {_id} of pending) {
		await sendOrder(_id);
	}
};

const startOrdersSync = () => {
	if (!client.isEnabled()) {
		return;
	}

	let isRunning = false;
	cron.schedule("* * * * *", async () => {
		if (isRunning) {
			return;
		}
		isRunning = true;
		try {
			await sendPendingOrders();
		} catch (e) {
			console.error("HugeProfit orders sync:", e);
		} finally {
			isRunning = false;
		}
	});
};

module.exports = {
	sendOrder,
	resendOrder,
	sendPendingOrders,
	startOrdersSync,
};
