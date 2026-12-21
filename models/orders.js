const {Schema, model} = require('mongoose');
const Joi = require("joi");
const {handleMongooseError} = require('../helpers')
const normalizePhone = require("../helpers/normalizePhone");

const statusList = ['Новий', 'Прийняте в роботу', 'Збирається', 'Зібрано', 'Відправлено', 'Відміна']

const crmStatusList = ['pending', 'sent', 'error']

const crmSchema = new Schema({
	status:        {
		type:     String,
		enum:     crmStatusList,
		required: true,
	},
	attempts:      {
		type:    Number,
		default: 0,
	},
	nextAttemptAt: Date,
	sentAt:        Date,
	orderId:       Number,
	error:         String,
	checkedAt:     Date,
	lastStatus:    String,
}, {_id: false})

const sourceSchema = new Schema({
	utmSource:   String,
	utmMedium:   String,
	utmCampaign: String,
	utmContent:  String,
	utmTerm:     String,
	clickId:     String,
	app:         String,
	referrer:    String,
	landedAt:    Date,
	landingProductId: String,
}, {_id: false})

const ordersSchema = new Schema({
	owner:          {
		type:     String,
		ref:      "user",
		required: false,
	},
	isOptUser:      {
		type:     Boolean,
		required: false
	},
	isDropUser:     {
		type:     Boolean,
		required: false
	},
	email:          {
		type:     String,
		required: true
	},
	firstName:      {
		type:     String,
		required: true
	},
	lastName:       {
		type:     String,
		required: true
	},
	number:         {
		type:     String,
		set: (value) => normalizePhone(value),
		required: true
	},
	city:           {
		type:     String,
		required: true
	},
	warehouse:      {
		type:     String,
		required: false
	},
	paymentMethod:  {
		type:     String,
		required: true
	},
	comments:       {
		type:     String,
		required: false
	},
	amount:         {
		type:     Number,
		required: true
	},
	deliveryMethod: {
		type:     String,
		required: true
	},
	status:         {
		type:     String,
		enum:     statusList,
		required: true
	},
	address:        {
		type:     String,
		required: false
	},
	building:       {
		type:     String,
		required: false
	},
	apartment:      {
		type:     String,
		required: false
	},
	orderNumber:    {
		type:     String,
		required: true
	},
	idempotencyKey: {
		type:   String,
		select: false,
		index:  {unique: true, sparse: true},
	},
	crm:            {
		type:   crmSchema,
		select: false,
	},
	source:         {
		type:   sourceSchema,
		select: false,
	},

	orderedItems: [
		{
			productId: {
				type:     String,
				required: true
			},
			images:    {
				type: String,

			},
			code:      {
				type:     String,
				required: false,
				default:  "",
			},
			amount:    {
				type:     Number,
				required: true
			},
			name:      {
				type:     String,
				required: true
			},
			quantity:  {
				type:     Number,
				required: true
			},
			sale:      {
				type:     Boolean,
				required: false
			},
			isChecked:      {
				type:     Boolean,
				required: false,
				default:  false,
			},
		},
	],
}, {versionKey: false, timestamps: true})

ordersSchema.index({'crm.status': 1, 'crm.nextAttemptAt': 1}, {sparse: true})

ordersSchema.post('save', handleMongooseError)
// якщо при спробы сейв сталась помилка виконай цю мідлвар

const phoneJoi = Joi.string()
	.required()
	.custom((value, helpers) => {
		try {
			return normalizePhone(value);
		} catch (e) {
			return helpers.error("any.invalid");
		}
	}, "phone normalization")
	.messages({
		"any.required": "Введіть номер телефону",
		"string.empty": "Введіть номер телефону",
		"any.invalid":  "Невірний номер телефону. Перевірте кількість цифр і код оператора",
	});

const addSchema = Joi.object({
	email:          Joi.string().required(),
	firstName:      Joi.string().required(),
	lastName:       Joi.string().required(),
	number:         phoneJoi,
	city:           Joi.string().required(),
	warehouse:      Joi.string().allow('').optional(),
	paymentMethod:  Joi.string().required(),
	comments:       Joi.string().empty('').allow( null),
	amount:         Joi.number().required(),
	deliveryMethod: Joi.string().required(),
	status:         Joi.string().valid(...statusList).required(),
	address:        Joi.string().allow('').optional(),
	building:       Joi.string().allow('').optional(),
	apartment:      Joi.string().allow('').optional(),
	isOptUser:      Joi.boolean(),
	isDropUser:     Joi.boolean(),
	orderNumber:    Joi.string(),
	idempotencyKey: Joi.string().guid({version: "uuidv4"}),
	source:         Joi.object({
		utmSource:   Joi.string().max(500).allow(''),
		utmMedium:   Joi.string().max(500).allow(''),
		utmCampaign: Joi.string().max(500).allow(''),
		utmContent:  Joi.string().max(500).allow(''),
		utmTerm:     Joi.string().max(500).allow(''),
		clickId:     Joi.string().max(50).allow(''),
		app:         Joi.string().max(50).allow(''),
		referrer:    Joi.string().max(500).allow(''),
		landedAt:    Joi.date().iso(),
		landingProductId: Joi.string().max(50).allow(''),
	}).unknown(true),
	orderedItems:   Joi.array().items(Joi.object({
		productId: Joi.number().required(),
		name:      Joi.string().required(),
		quantity:  Joi.number().required(),
		amount:    Joi.number().required(),
		images:    Joi.string(),
		code:      Joi.string().allow('').optional(),
		sale:      Joi.bool(),
		isChecked: Joi.bool().default(false),
	})).required()

})

const updateCheckedSchema = Joi.object({
	productId: Joi.string().required(),
	isChecked: Joi.boolean().required(),
})

const updateStatusSchema = Joi.object({
	status: Joi.string().valid(...statusList).required(),
}).unknown(false);

const schemas = {
	addSchema,
	updateCheckedSchema,
	updateStatusSchema,
}

const orders = model("orders", ordersSchema)

module.exports = {
	orders,
	schemas,
}