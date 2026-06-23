const repositoryFactory = require('@app-core/repository-factory');

const CreatorCard = repositoryFactory('CreatorCard');

async function softDeleteBySlug(data) {
  const deleted = Date.now();
  const Model = CreatorCard.raw();
  const card = await Model.findOneAndUpdate(
    { slug: data.slug, deleted: null },
    { deleted, updated: deleted },
    { new: true, lean: true }
  );

  return card;
}

module.exports = {
  ...CreatorCard,
  softDeleteBySlug,
};
