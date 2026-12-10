const EMPTY_VALUES = ["", "—"];

const clean = (value) => {
	const text = String(value ?? "").trim();
	return EMPTY_VALUES.includes(text) ? "" : text;
};

const joinFilled = (parts, separator) => parts.filter(Boolean).join(separator);

const round = (value) => Math.round(value * 100) / 100;

const getCustomerType = ({isOptUser, isDropUser}) => {
	if (isDropUser) {
		return "Дроп";
	}
	return isOptUser ? "Опт" : "Роздріб";
};

const buildAddress = (order) => {
	const building = clean(order.building);
	const apartment = clean(order.apartment);

	const address = joinFilled([
		clean(order.address),
		building && `буд. ${building}`,
		apartment && `кв. ${apartment}`,
	], ", ");

	return {
		address_1:     clean(order.warehouse) || address || "Не вказано",
		city:          clean(order.city) || "Не вказано",
		delivery_cost: 0,
	};
};

const buildComment = (order) => {
	const comments = clean(order.comments);

	return joinFilled([
		getCustomerType(order),
		clean(order.deliveryMethod),
		`Отримувач: ${order.firstName} ${order.lastName}, ${order.number}`,
		comments && `Коментар: ${comments}`,
	], ". ");
};

const toCrmOrder = (order, {statusId, crmProductIds = new Map()} = {}) => ({
	order_id:      order.orderNumber,
	first_name:    order.firstName,
	last_name:     order.lastName,
	phone:         order.number,
	email:         order.email,
	address:       buildAddress(order),
	price:         order.amount,
	currency:      "UAH",
	reserve_stock: false,
	created_at:    Math.floor(order.createdAt.getTime() / 1000),
	...(statusId && {status: statusId}),
	info:          {
		order_text:   order.orderNumber,
		payment_type: order.paymentMethod,
		comment:      buildComment(order),
	},
	items:         order.orderedItems.map((item, index) => ({
		id:               String(index + 1),
		name:             item.name,
		product_id:       item.productId,
		...(crmProductIds.has(item.productId) && {local_product_id: crmProductIds.get(item.productId)}),
		quantity:         item.quantity,
		price:            round(item.amount / item.quantity),
		total:            item.amount,
		is_paid:          false,
	})),
});

module.exports = {toCrmOrder};
