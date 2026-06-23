/* eslint-disable no-await-in-loop */
const { randomBytes } = require('crypto');
const { throwAppError, ERROR_CODE } = require('@app-core/errors');
const CreatorCard = require('@app/repository/creator-card');
const { CreatorCardMessages } = require('@app/messages');

const SLUG_PATTERN = /^[A-Za-z0-9_-]+$/;
const ACCESS_CODE_PATTERN = /^[A-Za-z0-9]{6}$/;
const URL_PATTERN = /^https?:\/\//;
const MAX_SLUG_LENGTH = 50;
const SUFFIX_LENGTH_WITH_SEPARATOR = 7;

function generateSuffix() {
  return randomBytes(8)
    .toString('base64url')
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 6);
}

function slugifyTitle(title) {
  return title
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '');
}

function limitSlugBase(slug, shouldLeaveSuffixRoom) {
  const maxLength = shouldLeaveSuffixRoom
    ? MAX_SLUG_LENGTH - SUFFIX_LENGTH_WITH_SEPARATOR
    : MAX_SLUG_LENGTH;

  return slug.slice(0, maxLength).replace(/-+$/g, '');
}

async function buildSlug(title) {
  let slug = limitSlugBase(slugifyTitle(title), false);
  let candidateSlug = slug;
  let existingCard;

  if (candidateSlug.length >= 5) {
    existingCard = await CreatorCard.findOne({
      query: { slug: candidateSlug },
    });
  }

  if (candidateSlug.length < 5 || existingCard) {
    slug = candidateSlug.length
      ? limitSlugBase(candidateSlug, true)
      : limitSlugBase(slugifyTitle(`card-${Date.now()}`), true);

    do {
      candidateSlug = `${slug}-${generateSuffix()}`;
      existingCard = await CreatorCard.findOne({
        query: { slug: candidateSlug },
      });
    } while (existingCard);
  }

  return candidateSlug;
}

function assertAccessCodeRules(data, options = {}) {
  if (data.access_type === 'private' && !data.access_code) {
    throwAppError(CreatorCardMessages.PRIVATE_ACCESS_CODE_REQUIRED, ERROR_CODE.AC01);
  }

  if (data.access_type === 'public' && options.hasAccessCode) {
    throwAppError(CreatorCardMessages.PUBLIC_ACCESS_CODE_NOT_ALLOWED, ERROR_CODE.AC05);
  }

  if (data.access_type === 'private' && !ACCESS_CODE_PATTERN.test(data.access_code)) {
    throwAppError(CreatorCardMessages.INVALID_ACCESS_CODE_FORMAT, ERROR_CODE.INVLDDATA);
  }
}

function assertLinks(links) {
  if (!Array.isArray(links)) return;

  links.forEach((link) => {
    if (!URL_PATTERN.test(link.url)) {
      throwAppError(CreatorCardMessages.INVALID_LINK_URL, ERROR_CODE.INVLDDATA);
    }
  });
}

function assertServiceRates(serviceRates) {
  if (!serviceRates) return;

  if (!Array.isArray(serviceRates.rates) || !serviceRates.rates.length) {
    throwAppError(CreatorCardMessages.EMPTY_SERVICE_RATES, ERROR_CODE.INVLDDATA);
  }

  serviceRates.rates.forEach((rate) => {
    if (!Number.isInteger(rate.amount) || rate.amount < 1) {
      throwAppError(CreatorCardMessages.INVALID_RATE_AMOUNT, ERROR_CODE.INVLDDATA);
    }
  });
}

function assertCreatorCardBusinessRules(data) {
  if (data.slug && !SLUG_PATTERN.test(data.slug)) {
    throwAppError(CreatorCardMessages.INVALID_SLUG, ERROR_CODE.INVLDDATA);
  }

  assertLinks(data.links);
  assertServiceRates(data.service_rates);
}

function stripMongoIds(value) {
  if (value && typeof value.toObject === 'function') {
    return stripMongoIds(value.toObject());
  }

  if (Array.isArray(value)) {
    return value.map(stripMongoIds);
  }

  if (value && typeof value === 'object') {
    const cleanValue = {};
    Object.keys(value).forEach((key) => {
      if (key !== '_id') {
        cleanValue[key] = stripMongoIds(value[key]);
      }
    });
    return cleanValue;
  }

  return value;
}

function toPlainCard(card) {
  if (card && typeof card.toObject === 'function') {
    return card.toObject();
  }

  return card;
}

function serializeCreatorCard(card, options = {}) {
  const plainCard = toPlainCard(card);

  const response = {
    id: plainCard._id,
    title: plainCard.title,
    description: plainCard.description,
    slug: plainCard.slug,
    creator_reference: plainCard.creator_reference,
    links: stripMongoIds(plainCard.links),
    service_rates: stripMongoIds(plainCard.service_rates),
    status: plainCard.status,
    access_type: plainCard.access_type,
    created: plainCard.created,
    updated: plainCard.updated,
    deleted: plainCard.deleted,
  };

  if (options.includeAccessCode) {
    response.access_code = plainCard.access_code || null;
  }

  Object.keys(response).forEach((key) => {
    if (typeof response[key] === 'undefined') {
      delete response[key];
    }
  });

  return response;
}

function serializeCreatorCardForCreate(card) {
  return serializeCreatorCard(card, { includeAccessCode: true });
}

function serializeCreatorCardForPublicRetrieval(card) {
  return serializeCreatorCard(card, { includeAccessCode: false });
}

module.exports = {
  assertAccessCodeRules,
  assertCreatorCardBusinessRules,
  buildSlug,
  serializeCreatorCardForCreate,
  serializeCreatorCardForPublicRetrieval,
};
