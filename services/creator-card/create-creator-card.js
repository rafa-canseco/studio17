const validator = require('@app-core/validator');
const { throwAppError, ERROR_CODE } = require('@app-core/errors');
const { appLogger } = require('@app-core/logger');
const CreatorCard = require('@app/repository/creator-card');
const { CreatorCardMessages } = require('@app/messages');
const {
  assertAccessCodeRules,
  assertCreatorCardBusinessRules,
  buildSlug,
  serializeCreatorCardForCreate,
} = require('./utils');

const spec = `root {
  title string<trim|lengthBetween:3,100>
  description? string<trim|maxLength:500>
  slug? string<trim|lengthBetween:5,50>
  creator_reference string<trim|length:20>
  links[]? {
    title string<trim|lengthBetween:1,100>
    url string<trim|maxLength:200>
  }
  service_rates? {
    currency string(NGN|USD|GBP|GHS)
    rates[] {
      name string<trim|lengthBetween:3,100>
      description string<trim|maxLength:250>
      amount number<min:1>
    }
  }
  status string(draft|published)
  access_type? string(public|private)
  access_code? string<trim>
}`;

const parsedSpec = validator.parse(spec);

async function createCreatorCard(serviceData, options = {}) {
  const data = validator.validate(serviceData, parsedSpec);
  let response;
  const hasAccessCode = Object.hasOwn(data, 'access_code');

  try {
    data.access_type = data.access_type || 'public';
    data.access_code = hasAccessCode ? data.access_code : null;

    assertCreatorCardBusinessRules(data);
    assertAccessCodeRules(data, { hasAccessCode });

    if (data.slug) {
      const existingCard = await CreatorCard.findOne({
        query: { slug: data.slug },
      });

      if (existingCard) {
        throwAppError(CreatorCardMessages.SLUG_TAKEN, ERROR_CODE.SL02);
      }
    } else {
      data.slug = await buildSlug(data.title);
    }

    const payload = {
      title: data.title,
      description: data.description,
      slug: data.slug,
      creator_reference: data.creator_reference,
      links: data.links,
      service_rates: data.service_rates,
      status: data.status,
      access_type: data.access_type,
      access_code: data.access_code,
      deleted: null,
    };

    const createdCard = await CreatorCard.create(payload, options);

    response = serializeCreatorCardForCreate(createdCard);
  } catch (error) {
    if (error.errorCode === ERROR_CODE.DUPLRCRD) {
      throwAppError(CreatorCardMessages.SLUG_TAKEN, ERROR_CODE.SL02);
    }

    appLogger.errorX(error, 'create-creator-card-error');
    throw error;
  }

  return response;
}

module.exports = createCreatorCard;
