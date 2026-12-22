<template>
  <div v-if="!$fetchState.pending">
    <DruxtEntity
      v-for="paragraph of rootParagraphs"
      :key="paragraph.id"
      :langcode="langcode"
      :type="paragraph.type"
      :uuid="paragraph.id"
      v-bind="{ ...$attrs }"
    >
      <template v-if="isLayout(paragraph)" #default="{ entity }">
        <DruxtLayoutParagraph
          :entity="withSettings(entity, paragraph)"
          :children="getChildren(paragraph)"
          :langcode="langcode"
          :nested="nested"
          v-bind="{ ...$attrs }"
        />
      </template>
    </DruxtEntity>
  </div>

  <div v-else />
</template>

<script>
import { DruxtFieldMixin } from 'druxt-entity'

export default {
  mixins: [DruxtFieldMixin],

  // On a full static site, a component created in the browser takes the data
  // the page stored under its key. Nuxt's own key is a count, so it could be
  // the data of another entity's field.
  fetchKey(getCounter) {
    const key = ['DruxtFieldLayoutParagraphs', this.langcode, this.related]
      .filter((o) => o)
      .join(':')
    return [key, getCounter(key)].join(':')
  },

  data: () => ({
    paragraphs: [],
  }),

  async fetch() {
    // The paragraphs of an earlier link don't outlive it if this one fails.
    this.paragraphs = []

    // Use API proxy if enabled.
    const address = ({ href } = {}) =>
      href && (this.$druxt.settings.proxy || {}.api)
        ? href.replace(this.$druxt.settings.baseUrl, '')
        : href

    let href = address(this.model.links.related)
    let paragraphs = []
    const fetched = []

    // JSON:API sends a long field in pages. Stop at a page already fetched.
    do {
      fetched.push(href)
      const { data } = await this.$druxt.axios.get(href)
      paragraphs = paragraphs.concat(data.data || [])
      href = address((data.links || {}).next)
    } while (href && !fetched.includes(href))

    this.paragraphs = paragraphs
  },

  computed: {
    /**
     * The JSON:API link to the field's paragraphs.
     *
     * @return {string}
     */
    related: ({ model }) => (((model || {}).links || {}).related || {}).href,

    /**
     * The child paragraphs of each layout inside another layout, by layout ID.
     *
     * @return {object}
     */
    nested: ({ paragraphs, getChildren, getSettings, isLayout }) =>
      Object.fromEntries(
        (paragraphs || [])
          .filter((o) => isLayout(o) && getSettings(o).parent_uuid)
          .map((o) => [o.id, getChildren(o)])
      ),

    /**
     * Root level paragraphs.
     *
     * @return {object[]}
     */
    rootParagraphs: ({ paragraphs, getSettings }) =>
      (paragraphs || []).filter((o) => !getSettings(o).parent_uuid),
  },

  watch: {
    // The link changes with the entity, its revision and its language.
    async related() {
      // Nuxt's $fetch() returns a running fetch instead of starting one, and
      // that fetch has the old link.
      if (this._fetchPromise) await this._fetchPromise
      return this.$fetch()
    },
  },

  methods: {
    /**
     * Returns the child paragraphs of a layout paragraph entity.
     *
     * @param {object} entity - The paragraph layout entity.
     *
     * @return {object[]} - An array of child paragraph entities.
     */
    getChildren(entity) {
      return this.paragraphs.filter(
        (o) => this.getSettings(o).parent_uuid === entity.id
      )
    },

    /**
     * Returns the Layout Paragraphs settings of a paragraph.
     *
     * JSON:API sends `null` where Drupal has no settings stored.
     *
     * @param {object} entity - The paragraph entity.
     *
     * @return {object}
     */
    getSettings(entity) {
      return (
        ((entity.attributes || {}).behavior_settings || {}).layout_paragraphs ||
        {}
      )
    },

    /**
     * Returns true if the provided entity is a layout paragraph.
     *
     * @param {object} entity - The entity.
     *
     * @return {boolean}
     */
    isLayout(entity) {
      return !!this.getSettings(entity).layout
    },

    /**
     * Returns the entity with the behavior settings of its paragraph.
     *
     * DruxtEntity leaves the settings out when its query is filtered by the
     * display schema, and the layout decides the Wrapper component.
     *
     * @param {object} entity - The entity from DruxtEntity.
     * @param {object} paragraph - The paragraph from the field.
     *
     * @return {object}
     */
    withSettings(entity, paragraph) {
      const { behavior_settings } = paragraph.attributes
      return {
        ...entity,
        attributes: { ...entity.attributes, behavior_settings },
      }
    },
  },
}
</script>
