const cron = require("node-cron");

const ordersRepository = require("../../repositories/ordersRepository");
const client = require("./client");

const ORDER_STATUSES = {
	pending:    "Прийняте в роботу",
	processing: "Прийняте в роботу",
	cancelled:  "Відміна",
};

const CUSTOM_ORDER_STATUSES = {
	"новий": "Новий",
};

const SALE_STATUSES = {
	"reserve_sale":  "Збирається",
	"saled":         "Відправлено",
	"delivery":      "Відправлено",
	"delivering":    "Відправлено",
	"on-delivering": "Відправлено",
};

const ACTIVE_DAYS = 30;
const BATCH_SIZE = 60;

const toSiteStatus = async (crmOrder) => {
	if (crmOrder.sale_id && crmOrder.sale_status) {
		return SALE_STATUSES[crmOrder.sale_status];
	}

	const status = String(crmOrder.local_status ?? crmOrder.status ?? "");
	if (ORDER_STATUSES[status]) {
		return ORDER_STATUSES[status];
	}

	const statuses = await client.getOrderStatuses();
	const custom = statuses.find(({id}) => String(id) === status);
	return custom && CUSTOM_ORDER_STATUSES[String(custom.name).trim().toLowerCase()];
};

const syncOrderStatus = async (order) => {
	const crmOrder = await client.getOrder(order.crm.orderId);
	const siteStatus = await toSiteStatus(crmOrder);
	const isChanged = Boolean(siteStatus) && siteStatus !== order.crm.lastStatus;

	await ordersRepository.updateCrmStatus(order._id, {
		checkedAt:  new Date(),
		lastStatus: siteStatus || order.crm.lastStatus,
		status:     isChanged && siteStatus !== order.status ? siteStatus : undefined,
	});
};

const syncStatuses = async () => {
	const since = new Date(Date.now() - ACTIVE_DAYS * 24 * 60 * 60 * 1000);
	const orders = await ordersRepository.findForStatusSync({since, limit: BATCH_SIZE});
	for (const order of orders) {
		try {
			await syncOrderStatus(order);
		} catch (e) {
			console.error(`HugeProfit status sync, order ${order.orderNumber}:`, e.message);
		}
	}
};

const startStatusSync = () => {
	if (!client.isEnabled()) {
		return;
	}

	let isRunning = false;
	cron.schedule("*/5 * * * *", async () => {
		if (isRunning) {
			return;
		}
		isRunning = true;
		try {
			await syncStatuses();
		} catch (e) {
			console.error("HugeProfit status sync:", e);
		} finally {
			isRunning = false;
		}
	});
};

module.exports = {
	syncStatuses,
	startStatusSync,
};
