const axios = require("axios");

const BASE_URL = "https://crm.h-profit.com/bapi-v2";
const TIMEOUT_MS = 10000;
const MAX_BARCODES = 500;
const CACHE_TTL_MS = 60 * 60 * 1000;
const PERMANENT_STATUSES = [400, 404, 409, 422];

const isEnabled = () => process.env.HUGEPROFIT_ENABLED === "true" && Boolean(process.env.HUGEPROFIT_API_KEY);

const request = async (method, url, {params, data} = {}) => {
	try {
		const response = await axios({
			method,
			url,
			params,
			data,
			baseURL: BASE_URL,
			timeout: TIMEOUT_MS,
			headers: {Authorization: process.env.HUGEPROFIT_API_KEY},
		});
		return response.data.data;
	} catch (e) {
		const status = e.response?.status;
		const apiError = e.response?.data?.error;
		const details = apiError?.details ? ` ${JSON.stringify(apiError.details)}` : "";
		const error = new Error(`HugeProfit ${status || e.code || "error"}: ${apiError?.message || e.message}${details}`);
		error.isPermanent = PERMANENT_STATUSES.includes(status);
		throw error;
	}
};

const cached = (load) => {
	let value;
	let expiresAt = 0;
	return async () => {
		if (Date.now() >= expiresAt) {
			value = await load();
			expiresAt = Date.now() + CACHE_TTL_MS;
		}
		return value;
	};
};

const getIntegrationId = cached(async () => (await request("get", "/me")).integration_id);

const getOrderStatuses = cached(async () => {
	const {order_statuses: statuses = []} = await request("get", "/reference", {params: {types: "order_statuses"}});
	return statuses.filter(({integration_id: integrationId}) => integrationId === null);
});

const findOrder = async (orderNumber) => {
	const integrationId = await getIntegrationId();
	const found = await request("get", "/orders", {
		params: {order_id: orderNumber, integration_id: integrationId, linked: "all"},
	});
	return found.find((item) => String(item.order_id) === String(orderNumber) && item.integration_id === integrationId);
};

const findProductIds = async (ids) => {
	const products = await request("get", "/products", {params: {pids: ids.join(","), limit: ids.length}});
	return products.map(({id}) => String(id));
};

const findProductsByBarcodes = (barcodes) => request("get", "/products", {
	params: {barcode: barcodes.slice(0, MAX_BARCODES).join(","), limit: MAX_BARCODES},
});

const getOrder = (id) => request("get", `/orders/${id}`);

const createOrder = (data) => request("post", "/orders", {data});

module.exports = {
	isEnabled,
	getOrderStatuses,
	findOrder,
	findProductIds,
	findProductsByBarcodes,
	getOrder,
	createOrder,
};
