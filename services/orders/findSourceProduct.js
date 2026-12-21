const goodsRepository = require("../../repositories/goodsRepository");

const findSourceProduct = async ({landingProductId, utmContent} = {}) => {
	try {
		for (const id of [landingProductId, utmContent].filter(Boolean)) {
			const product = await goodsRepository.findBySiteOrFeedId(id);
			if (product?.id) {
				return {productId: product.id, productName: product.name};
			}
		}
	} catch (e) {
		console.error(e);
	}
	return {};
};

module.exports = findSourceProduct;
