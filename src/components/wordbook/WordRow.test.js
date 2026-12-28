const React = require('react');
const { act, create } = require('react-test-renderer');
const { Pressable } = require('react-native');
const { PeekField, WordRow } = require('./WordRow');
const { Masked } = require('../Masked');
const { AppText } = require('../AppText');
let tree;
afterEach(async () => { await act(async () => tree?.unmount()); });
test('masked fields reveal immediately and never navigate after short or long releases', async () => {
  const open = jest.fn();
  await act(async () => { tree = create(<PeekField masked label="test" onOpen={open}><AppText>secret</AppText></PeekField>); });
  const press = () => tree.root.findByProps({ accessibilityLabel: 'test' }).props;
  // Releasing before the long-press timer fires must not open study.
  await act(async () => press().onPressIn());
  expect(tree.root.findByType(Masked).props.masked).toBe(false);
  await act(async () => { press().onPressOut(); press().onPress(); });
  expect(tree.root.findByType(Masked).props.masked).toBe(true);
  expect(open).not.toHaveBeenCalled();
  for (let i = 0; i < 2; i++) {
    await act(async () => { press().onPressIn(); press().onLongPress(); });
    expect(tree.root.findByType(Masked).props.masked).toBe(false);
    await act(async () => { press().onPressOut(); press().onPress(); });
    expect(tree.root.findByType(Masked).props.masked).toBe(true);
    expect(open).not.toHaveBeenCalled();
  }
  // iOS can send a second mouse/click sequence after releasing a touch.
  await act(async () => { press().onPressIn(); press().onPressOut(); press().onPress(); });
  expect(tree.root.findByType(Masked).props.masked).toBe(true);
  expect(open).not.toHaveBeenCalled();
});

test('visible fields still open study on a short tap, but not after a long press', async () => {
  const open = jest.fn();
  await act(async () => { tree = create(<PeekField masked={false} label="test" onOpen={open}><AppText>visible</AppText></PeekField>); });
  const press = () => tree.root.findByProps({ accessibilityLabel: 'test' }).props;
  await act(async () => { press().onPressIn(); press().onLongPress(); press().onPressOut(); press().onPress(); });
  expect(open).not.toHaveBeenCalled();
  await act(async () => { press().onPressIn(); press().onPressOut(); press().onPress(); });
  expect(open).toHaveBeenCalledTimes(1);
});

test('showing and hiding a field updates whether a short tap may open study', async () => {
  const open = jest.fn();
  const render = masked => <PeekField masked={masked} label="test" onOpen={open}><AppText>secret</AppText></PeekField>;
  await act(async () => { tree = create(render(true)); });
  const press = () => tree.root.findByProps({ accessibilityLabel: 'test' }).props;
  await act(async () => { press().onPressIn(); press().onPressOut(); press().onPress(); });
  expect(open).not.toHaveBeenCalled();
  await act(async () => tree.update(render(false)));
  await act(async () => { press().onPressIn(); press().onPressOut(); press().onPress(); });
  expect(open).toHaveBeenCalledTimes(1);
  await act(async () => tree.update(render(true)));
  await act(async () => { press().onPressIn(); press().onPressOut(); press().onPress(); });
  expect(open).toHaveBeenCalledTimes(1);
});
test('Space reveals until keyup and blur restores masking', async () => {
  await act(async () => { tree = create(<PeekField masked label="test" onOpen={jest.fn()}><AppText>secret</AppText></PeekField>); });
  const press = tree.root.findByProps({ accessibilityLabel: 'test' });
  await act(async () => press.props.onKeyDown({ key: ' ', preventDefault: jest.fn() }));
  expect(tree.root.findByType(Masked).props.masked).toBe(false);
  await act(async () => press.props.onKeyUp({ key: ' ', preventDefault: jest.fn() }));
  expect(tree.root.findByType(Masked).props.masked).toBe(true);
  await act(async () => press.props.onKeyDown({ key: ' ', preventDefault: jest.fn() }));
  await act(async () => press.props.onBlur());
  expect(tree.root.findByType(Masked).props.masked).toBe(true);
});

test('holding one masked field leaves adjacent fields masked and release hides it again', async () => {
  const open = jest.fn();
  await act(async () => { tree = create(<>
    <PeekField masked label="first" onOpen={open}><AppText>first secret</AppText></PeekField>
    <PeekField masked label="second" onOpen={open}><AppText>second secret</AppText></PeekField>
  </>); });
  const first = () => tree.root.findByProps({ accessibilityLabel: 'first' }).props;
  await act(async () => { first().onPressIn(); first().onLongPress(); });
  expect(tree.root.findAllByType(Masked).map(node => node.props.masked)).toEqual([false, true]);
  // A ScrollView taking over the press must restore the hidden value too.
  await act(async () => first().onPressOut());
  expect(tree.root.findAllByType(Masked).every(node => node.props.masked)).toBe(true);
  expect(open).not.toHaveBeenCalled();
});
test('expansion and bookmarks do not open learning or change global masking', async () => {
  const open = jest.fn(), bookmark = jest.fn();
  await act(async () => { tree = create(<WordRow word={{ id:'a',word:'long',meanings:['긴 뜻'],chapter:'Day 1' }} prefs={{ maskWord:true,maskMeaning:true }} shown={{}} onOpen={open} onBookmark={bookmark} />); });
  await act(async () => tree.root.findByProps({ testID:'meaning-text' }).props.onTextLayout({ nativeEvent:{ lines:[1,2,3,4] } }));
  await act(async () => tree.root.findByProps({ accessibilityLabel:'뜻 전체 보기' }).props.onPress());
  expect(tree.root.findByProps({ testID:'meaning-text' }).props.numberOfLines).toBeUndefined();
  expect(tree.root.findAllByType(Masked).every(n => n.props.masked)).toBe(true);
  await act(async () => tree.root.findByProps({ accessibilityLabel:'MY VOCA에 저장' }).props.onPress());
  expect(bookmark).toHaveBeenCalledTimes(1);
  expect(open).not.toHaveBeenCalled();
});
