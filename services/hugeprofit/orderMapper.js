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

const SOURCE_NAMES = {
	google:    "Google",
	facebook:  "Facebook",
	fb:        "Facebook",
	instagram: "Instagram",
	ig:        "Instagram",
	tiktok:    "TikTok",
	telegram:  "Telegram",
	youtube:   "YouTube",
	viber:     "Viber",
	bing:      "Bing",
};
const APP_NAMES = {instagram: "Instagram", facebook: "Facebook"};
const PAID_MEDIUM = /^(cpc|ppc|cpm|cpa|paid.*|display|ads?)$/i;
const REFERRERS = [
	[/(^|\.)google\./, "Google, пошук"],
	[/(^|\.)bing\.com$/, "Bing, пошук"],
	[/(^|\.)instagram\.com$/, "Instagram"],
	[/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, "Facebook"],
	[/(^|\.)(t\.me|telegram\.org)$/, "Telegram"],
	[/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"],
	[/(^|\.)tiktok\.com$/, "TikTok"],
];

const describeReferrer = (host) => {
	const match = REFERRERS.find(([pattern]) => pattern.test(host));
	return match ? match[1] : host.replace(/^www\./, "");
};

const describeUtm = (source) => {
	const utmSource = clean(source.utmSource);
	const medium = clean(source.utmMedium);
	const campaign = clean(source.utmCampaign);
	const name = SOURCE_NAMES[utmSource.toLowerCase()] || utmSource;
	const isPaid = PAID_MEDIUM.test(medium) || Boolean(source.clickId);

	if (campaign) {
		return `${name}, ${isPaid ? "реклама" : "кампанія"} «${campaign}»`;
	}
	if (isPaid) {
		return `${name}, реклама`;
	}
	return medium ? `${name} (${medium})` : name;
};

const describeSource = (source = {}) => {
	if (clean(source.utmSource)) {
		return describeUtm(source);
	}
	if (source.clickId === "google") {
		return "Google, реклама";
	}
	if (APP_NAMES[source.app]) {
		return APP_NAMES[source.app];
	}
	const referrer = clean(source.referrer);
	if (source.clickId === "meta") {
		const name = referrer && describeReferrer(referrer);
		return Object.values(APP_NAMES).includes(name) ? name : "Facebook або Instagram";
	}
	if (referrer) {
		return describeReferrer(referrer);
	}
	return "Прямий захід";
};

const buildUtm = (source) => {
	const utm = {
		utm_source:   clean(source?.utmSource),
		utm_medium:   clean(source?.utmMedium),
		utm_content:  clean(source?.utmContent),
		utm_term:     clean(source?.utmTerm),
		utm_campaign: clean(source?.utmCampaign),
	};
	return utm.utm_source ? Object.fromEntries(Object.entries(utm).filter(([, value]) => value)) : null;
};

const buildComment = (order, sourceProduct) => {
	const comments = clean(order.comments);
	const utm = buildUtm(order.source);
	const tag = utm && {...utm, ...(sourceProduct && {product_id: sourceProduct.id})};

	return joinFilled([
		`Джерело: ${describeSource(order.source ?? undefined)}` +
			(sourceProduct ? `, товар: ${sourceProduct.name} (${sourceProduct.id})` : ""),
		joinFilled([getCustomerType(order), clean(order.deliveryMethod)], " · "),
		`Отримувач: ${order.firstName} ${order.lastName}, ${order.number}`,
		comments && `Коментар: ${comments}`,
		tag && `Мітка: ${Object.entries(tag).map(([key, value]) => `${key}=${value}`).join("&")}`,
	], ". ");
};

const toCrmOrder = (order, {statusId, crmProductIds = new Map(), sourceProduct} = {}) => ({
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
		comment:      buildComment(order, sourceProduct),
		...(buildUtm(order.source) && {utm: buildUtm(order.source)}),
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

module.exports = {toCrmOrder, describeSource};
