import 'regenerator-runtime/runtime'
import { createLocalVue, mount } from '@vue/test-utils'

import DruxtFieldComponent from '../../src/components/DruxtFieldLayoutParagraphs.vue'

// Setup local vue instance.
const localVue = createLocalVue()

const mockData = {
  data: [
    {
      attributes: {
        behavior_settings: {
          layout_paragraphs: {
            layout: 'twocol',
          },
        },
      },
      type: 'paragraph--layout_paragraphs',
      id: 'test-layout',
    },
    {
      attributes: {
        behavior_settings: {
          layout_paragraphs: {
            parent_uuid: 'test-layout',
          },
        },
      },
      type: 'paragraph--text',
      id: 'test-child',
    },
    {
      attributes: {
        behavior_settings: {
          layout_paragraphs: {
            layout: '',
            parent_uuid: '',
          },
        },
      },
      type: 'paragraph--text',
      id: 'test-root',
    },
  ],
}

// A DruxtEntity that hands its slot the resource without its settings, as a
// query filtered by the display schema does.
const DruxtEntity = {
  props: { langcode: String, type: String, uuid: String },
  render(h) {
    const entity = { type: this.type, id: this.uuid, attributes: {} }
    const { default: slot } = this.$scopedSlots
    return h('div', slot ? slot({ entity }) : this.uuid)
  },
}

const DruxtLayoutParagraph = {
  props: { children: Array, entity: Object, langcode: String },
  render: (h) => h('section'),
}

// Mount the component as it renders once the paragraphs have loaded.
const mountLoaded = async (paragraphs, propsData = {}, mocks = {}) => {
  const wrapper = mount(DruxtFieldComponent, {
    localVue,
    mocks: { $fetchState: { pending: false }, ...mocks },
    propsData: { schema: {}, ...propsData },
    stubs: { DruxtEntity, DruxtLayoutParagraph },
  })
  await wrapper.setData({ paragraphs })
  return wrapper
}

// Mount the Vue component.
const mountComponent = function () {
  return mount(DruxtFieldComponent, {
    localVue,
    mocks: {
      $fetchState: { pending: true },
      $druxt: {
        axios: { get: jest.fn(() => ({ data: mockData })) },
        settings: { proxy: false },
      },
      $nuxt: { context: {} },
    },
    propsData: {
      schema: {},
      value: { links: { related: { href: '' } } },
    },
  })
}

describe('DruxtFieldLayoutParagraphs', () => {
  test('Default', async () => {
    // Mount the component.
    const wrapper = mountComponent()

    // Simulate the Nuxt fetch hook.
    await wrapper.vm.$options.fetch.call(wrapper.vm)

    // Assert data and props are as expected.
    expect(wrapper.vm.rootParagraphs).toStrictEqual([
      mockData.data[0],
      mockData.data[2],
    ])

    expect(wrapper.vm.isLayout(mockData.data[0])).toBe(true)
    expect(wrapper.vm.getChildren(mockData.data[0])[0]).toBe(mockData.data[1])

    expect(wrapper.vm.isLayout(mockData.data[1])).toBe(false)
    expect(wrapper.vm.isLayout(mockData.data[2])).toBe(false)
  })

  test('Paragraph without settings', async () => {
    // JSON:API sends null where Drupal has no settings stored, and leaves the
    // field out where the resource disables it.
    const wrapper = await mountLoaded([
      { type: 'paragraph--text', id: 'missing', attributes: {} },
      {
        type: 'paragraph--text',
        id: 'null',
        attributes: { behavior_settings: null },
      },
      ...mockData.data,
    ])

    expect(
      wrapper.findAllComponents(DruxtEntity).wrappers.map((o) => o.vm.uuid)
    ).toStrictEqual(['missing', 'null', 'test-layout', 'test-root'])
    expect(
      wrapper.findComponent(DruxtLayoutParagraph).props('children')
    ).toStrictEqual([mockData.data[1]])
  })

  test('Paragraph keys', async () => {
    const wrapper = await mountLoaded(mockData.data)

    expect(
      wrapper
        .findAllComponents(DruxtEntity)
        .wrappers.map((o) => o.vm.$vnode.key)
    ).toStrictEqual(['test-layout', 'test-root'])
  })

  test('Layout settings', async () => {
    // The layout decides the wrapper component, so it can't depend on the
    // fields DruxtEntity asked for.
    const wrapper = await mountLoaded(mockData.data)

    expect(
      wrapper.findComponent(DruxtLayoutParagraph).props('entity')
    ).toStrictEqual(mockData.data[0])
  })

  test('Language', async () => {
    const wrapper = await mountLoaded(mockData.data, { langcode: 'es' })

    expect(
      wrapper
        .findAllComponents(DruxtEntity)
        .wrappers.map((o) => o.props('langcode'))
    ).toStrictEqual(['es', 'es'])
    expect(wrapper.findComponent(DruxtLayoutParagraph).props('langcode')).toBe(
      'es'
    )
  })

  test('Changed value', async () => {
    const value = (href) => ({ links: { related: { href } } })
    const $fetch = jest.fn()
    const wrapper = await mountLoaded(
      mockData.data,
      { value: value('/a') },
      { $fetch }
    )

    // The same link in a new object has nothing to fetch.
    await wrapper.setProps({ value: value('/a') })
    await localVue.nextTick()
    expect($fetch).not.toHaveBeenCalled()

    // A new link waits for the running fetch, which $fetch() would return.
    let finish
    wrapper.vm._fetchPromise = new Promise((resolve) => (finish = resolve))
    await wrapper.setProps({ value: value('/b') })
    await localVue.nextTick()
    expect($fetch).not.toHaveBeenCalled()

    finish()
    await wrapper.vm._fetchPromise
    await localVue.nextTick()
    expect($fetch).toHaveBeenCalledTimes(1)
  })

  test('Failed fetch', async () => {
    const get = jest.fn(() => Promise.reject(new Error('403')))
    const wrapper = await mountLoaded(
      mockData.data,
      { value: { links: { related: { href: '/b' } } } },
      { $druxt: { axios: { get }, settings: {} } }
    )

    // The paragraphs of the previous link don't outlive it.
    await expect(wrapper.vm.$options.fetch.call(wrapper.vm)).rejects.toThrow(
      '403'
    )
    expect(wrapper.vm.paragraphs).toStrictEqual([])
  })

  test('Fetch key', () => {
    // On a full static site a component created in the browser takes the data
    // stored under its key, so the key has to name what was fetched.
    const key = (href, langcode, counters = {}) => {
      const getCounter = (key) => (counters[key] = (counters[key] ?? -1) + 1)
      const { vm } = mount(DruxtFieldComponent, {
        localVue,
        mocks: { $fetchState: { pending: true } },
        propsData: {
          langcode,
          schema: {},
          value: { links: { related: { href } } },
        },
      })
      return vm.$options.fetchKey.call(vm, getCounter)
    }

    const keys = [
      key('/node/1/field_a'),
      // Another field, revision, entity, prefix and language.
      key('/node/1/field_b'),
      key('/node/1/field_a?resourceVersion=id%3A2'),
      key('/node/2/field_a'),
      key('/es/node/1/field_a'),
      key('/node/1/field_a', 'es'),
    ]
    expect(new Set(keys).size).toBe(keys.length)
    expect(key('/node/2/field_a')).toBe(keys[3])

    // The same field twice on one page.
    const page = {}
    expect(key('/node/1/field_a', undefined, page)).toBe(keys[0])
    expect(key('/node/1/field_a', undefined, page)).not.toBe(keys[0])
  })

  test('Paged fetch', async () => {
    // JSON:API sends 50 paragraphs at a time.
    const page = (id, next) => ({
      data: {
        data: [{ type: 'paragraph--text', id, attributes: {} }],
        links: next ? { next: { href: next } } : undefined,
      },
    })
    const fetchPages = async (pages, settings = {}) => {
      const get = jest.fn(async (href) => pages[href])
      const wrapper = await mountLoaded(
        [],
        { value: { links: { related: { href: 'http://cms/a' } } } },
        { $druxt: { axios: { get }, settings } }
      )
      await wrapper.vm.$options.fetch.call(wrapper.vm)
      return [
        wrapper.vm.paragraphs.map((o) => o.id),
        get.mock.calls.map(([href]) => href),
      ]
    }

    expect(
      await fetchPages({
        'http://cms/a': page('1', 'http://cms/a?2'),
        'http://cms/a?2': page('2', '/a?3'),
        '/a?3': page('3'),
      })
    ).toEqual([
      ['1', '2', '3'],
      ['http://cms/a', 'http://cms/a?2', '/a?3'],
    ])

    // Every page goes through the API proxy.
    expect(
      await fetchPages(
        { '/a': page('1', 'http://cms/a?2'), '/a?2': page('2') },
        { baseUrl: 'http://cms', proxy: true }
      )
    ).toEqual([
      ['1', '2'],
      ['/a', '/a?2'],
    ])

    // The proxied address of a page is the same page.
    expect(
      await fetchPages(
        { '/a': page('1', '/a') },
        { baseUrl: 'http://cms', proxy: true }
      )
    ).toEqual([['1'], ['/a']])

    // A field that holds one paragraph at most sends null when it's empty.
    expect(
      await fetchPages({ 'http://cms/a': { data: { data: null } } })
    ).toEqual([[], ['http://cms/a']])

    // A page that links to an earlier page ends the list.
    expect(
      await fetchPages({
        'http://cms/a': page('1', 'http://cms/a?2'),
        'http://cms/a?2': page('2', 'http://cms/a?2'),
      })
    ).toEqual([
      ['1', '2'],
      ['http://cms/a', 'http://cms/a?2'],
    ])
  })
})
