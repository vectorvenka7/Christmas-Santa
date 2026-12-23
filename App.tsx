import React, { useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ActivityIndicator, Alert, SafeAreaView, ScrollView, Share, StatusBar,
  StyleSheet, Text, TextInput, TouchableOpacity, View
} from 'react-native';

type Member = { id: string; name: string };
type Task = { id: string; title: string; details: string; assignedTo: string; done: boolean };
type Message = { id: string; author: string; body: string; createdAt: number };
type AppData = { displayName: string; groupName: string; inviteCode: string; members: Member[]; tasks: Task[]; messages: Message[] };

const STORAGE_KEY = 'christmas-santa-offline-v1';
const red = '#B91C2C';
const green = '#176B45';
const makeId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const makeCode = () => Math.random().toString(36).slice(2, 8).toUpperCase();

const emptyData: AppData = {
  displayName: '', groupName: '', inviteCode: '', members: [], tasks: [], messages: []
};

export default function App() {
  const [data, setData] = useState<AppData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [nameInput, setNameInput] = useState('');
  const [groupInput, setGroupInput] = useState('');
  const [friendInput, setFriendInput] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDetails, setTaskDetails] = useState('');
  const [assignee, setAssignee] = useState('');
  const [chatText, setChatText] = useState('');
  const [tab, setTab] = useState<'tasks' | 'chat' | 'friends'>('tasks');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then(raw => {
      if (raw) {
        try { setData({ ...emptyData, ...JSON.parse(raw) }); } catch { setData(emptyData); }
      }
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!loading) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {
      Alert.alert('Storage issue', 'Could not save your latest changes on this device.');
    });
  }, [data, loading]);

  const completed = useMemo(() => data.tasks.filter(t => t.done).length, [data.tasks]);

  function saveName() {
    const value = nameInput.trim();
    if (!value) return Alert.alert('Add your name', 'Enter a name to get started.');
    setData(d => ({ ...d, displayName: value }));
  }

  function createGroup() {
    const value = groupInput.trim();
    if (!value) return Alert.alert('Group name', 'Give your Christmas circle a name.');
    setData(d => ({
      ...d, groupName: value, inviteCode: makeCode(),
      members: [{ id: 'me', name: d.displayName }]
    }));
    setGroupInput('');
  }

  function addFriend() {
    const value = friendInput.trim();
    if (!value) return;
    if (data.members.some(m => m.name.toLowerCase() === value.toLowerCase())) {
      return Alert.alert('Already added', 'That name is already in your local friend list.');
    }
    setData(d => ({ ...d, members: [...d.members, { id: makeId(), name: value }] }));
    setFriendInput('');
  }

  function addTask() {
    if (!taskTitle.trim()) return Alert.alert('Task title', 'Give the task a short name.');
    if (data.members.length === 0) return Alert.alert('Add a friend', 'Add at least one person in the Friends tab first.');
    const target = assignee || data.members[0].id;
    setData(d => ({
      ...d,
      tasks: [{ id: makeId(), title: taskTitle.trim(), details: taskDetails.trim(), assignedTo: target, done: false }, ...d.tasks]
    }));
    setTaskTitle('');
    setTaskDetails('');
  }

  function toggleTask(id: string) {
    setData(d => ({ ...d, tasks: d.tasks.map(t => t.id === id ? { ...t, done: !t.done } : t) }));
  }

  function sendMessage() {
    const body = chatText.trim();
    if (!body) return;
    setData(d => ({ ...d, messages: [...d.messages, { id: makeId(), author: d.displayName, body, createdAt: Date.now() }] }));
    setChatText('');
  }

  async function shareInvite() {
    if (!data.groupName) return;
    await Share.share({
      message: '🎅 Christmas Santa circle: ' + data.groupName + '\nInvite code: ' + data.inviteCode +
        '\n\nThis is an offline planner. The code is a group label only; it does not sync or let another phone join yet.'
    });
  }

  function resetApp() {
    Alert.alert('Reset this app?', 'This clears your local profile, friends, tasks and chat from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: () => {
        setData(emptyData); setNameInput(''); setGroupInput(''); setFriendInput('');
      }}
    ]);
  }

  if (loading) return <View style={s.center}><ActivityIndicator color={red} size="large" /></View>;

  if (!data.displayName) return <SafeAreaView style={s.screen}>
    <StatusBar barStyle="light-content" />
    <View style={s.hero}>
      <Text style={s.snow}>❄️  ✨  ❄️</Text>
      <Text style={s.logo}>🎅 Christmas Santa</Text>
      <Text style={s.subtitle}>A little Christmas planning, right on your phone.</Text>
      <View style={s.panel}>
        <Text style={s.cardTitle}>First, what should we call you?</Text>
        <TextInput accessibilityLabel="Your name" style={s.input} placeholder="Your name" placeholderTextColor="#9B9290" value={nameInput} onChangeText={setNameInput} />
        <TouchableOpacity style={s.primary} onPress={saveName}><Text style={s.primaryText}>Let's get started</Text></TouchableOpacity>
        <Text style={s.note}>No account, no server, no sign-up. Your data stays on this device.</Text>
      </View>
    </View>
    <Text style={s.footer}>MADE FOR FRIENDS • BUILT FOR CHRISTMAS 🎄</Text>
  </SafeAreaView>;

  return <SafeAreaView style={s.screen}>
    <StatusBar barStyle="light-content" />
    <View style={s.topbar}>
      <View><Text style={s.topKicker}>LET'S SPREAD SOME JOY</Text><Text style={s.topTitle}>🎅 Christmas Santa</Text></View>
      <TouchableOpacity onPress={resetApp}><Text style={s.signout}>Reset</Text></TouchableOpacity>
    </View>
    <ScrollView contentContainerStyle={s.content}>
      <View style={s.welcome}><Text style={s.welcomeTitle}>Ho ho hello, {data.displayName}! 🎄</Text><Text style={s.welcomeSub}>Your offline Christmas planner.</Text></View>
      {!data.groupName ? <View style={s.panel}>
        <Text style={s.cardTitle}>Start your Christmas circle</Text>
        <TextInput accessibilityLabel="Group name" style={s.input} placeholder="Give your group a name" placeholderTextColor="#9B9290" value={groupInput} onChangeText={setGroupInput} />
        <TouchableOpacity style={s.primary} onPress={createGroup}><Text style={s.primaryText}>Create my circle</Text></TouchableOpacity>
        <Text style={s.note}>This version stores everything on this phone. Friends can be added manually; shared live groups need an online service.</Text>
      </View> : <>
        <View style={s.inviteCard}>
          <View style={{ flex: 1 }}><Text style={s.inviteLabel}>YOUR CHRISTMAS CIRCLE</Text><Text style={s.inviteTitle}>{data.groupName}</Text><Text style={s.inviteCode}>LOCAL CODE  {data.inviteCode}</Text></View>
          <TouchableOpacity style={s.inviteButton} onPress={shareInvite}><Text style={s.inviteButtonText}>＋ Share</Text></TouchableOpacity>
        </View>
        <View style={s.offlineNotice}><Text style={s.offlineText}>📱 Offline mode: your friends, tasks and chat are saved only on this device.</Text></View>
        <View style={s.tabs}>
          {(['tasks', 'chat', 'friends'] as const).map(t => <TouchableOpacity key={t} onPress={() => setTab(t)} style={[s.tab, tab === t && s.tabActive]}><Text style={[s.tabText, tab === t && s.tabTextActive]}>{t === 'tasks' ? '🎁 Tasks' : t === 'chat' ? '💬 Notes' : '👥 Friends'}</Text></TouchableOpacity>)}
        </View>
        {tab === 'tasks' && <>
          <View style={s.panel}>
            <Text style={s.cardTitle}>Give a little Christmas task</Text>
            <TextInput accessibilityLabel="Task title" style={s.input} placeholder="Task title" placeholderTextColor="#9B9290" value={taskTitle} onChangeText={setTaskTitle} />
            <TextInput accessibilityLabel="Task details" style={[s.input, { height: 76, textAlignVertical: 'top' }]} placeholder="Add a fun detail (optional)" placeholderTextColor="#9B9290" value={taskDetails} onChangeText={setTaskDetails} multiline />
            <Text style={s.fieldLabel}>ASSIGN TO</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              {data.members.map(m => <TouchableOpacity key={m.id} onPress={() => setAssignee(m.id)} style={[s.personChip, (assignee || data.members[0]?.id) === m.id && s.personChipActive]}><Text style={[s.personChipText, (assignee || data.members[0]?.id) === m.id && { color: '#fff' }]}>{m.name}</Text></TouchableOpacity>)}
            </ScrollView>
            <TouchableOpacity style={s.primary} onPress={addTask}><Text style={s.primaryText}>Add Christmas task ✨</Text></TouchableOpacity>
          </View>
          <Text style={s.sectionTitle}>The nice list <Text style={{ color: red }}>({completed}/{data.tasks.length})</Text></Text>
          {data.tasks.map(t => <View key={t.id} style={s.taskCard}>
            <TouchableOpacity accessibilityRole="checkbox" accessibilityState={{ checked: t.done }} style={s.check} onPress={() => toggleTask(t.id)}><Text style={{ fontSize: 19 }}>{t.done ? '✅' : '⭕'}</Text></TouchableOpacity>
            <View style={{ flex: 1 }}><Text style={[s.taskTitle, t.done && s.done]}>{t.title}</Text>{!!t.details && <Text style={s.taskDetails}>{t.details}</Text>}<Text style={s.taskMeta}>{t.done ? 'COMPLETED' : 'FOR ' + (data.members.find(m => m.id === t.assignedTo)?.name ?? 'A FRIEND').toUpperCase()}</Text></View>
            <TouchableOpacity onPress={() => Alert.alert('Delete task?', t.title, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => setData(d => ({ ...d, tasks: d.tasks.filter(x => x.id !== t.id) })) }])}><Text style={s.delete}>×</Text></TouchableOpacity>
          </View>)}
          {data.tasks.length === 0 && <Text style={s.empty}>No tasks yet. Add the first little bit of Christmas magic! 🎄</Text>}
        </>}
        {tab === 'chat' && <View style={s.panel}>
          <Text style={s.cardTitle}>Christmas notes 💬</Text>
          <Text style={s.note}>A local message board on this phone, not a live group chat.</Text>
          <View style={s.chatList}>{data.messages.map(m => <View key={m.id} style={[s.bubble, m.author === data.displayName && s.myBubble]}><Text style={s.author}>{m.author}</Text><Text style={s.messageText}>{m.body}</Text></View>)}</View>
          <TextInput accessibilityLabel="Write a note" style={s.input} placeholder="Write a note…" placeholderTextColor="#9B9290" value={chatText} onChangeText={setChatText} />
          <TouchableOpacity style={s.primary} onPress={sendMessage}><Text style={s.primaryText}>Save note</Text></TouchableOpacity>
        </View>}
        {tab === 'friends' && <View style={s.panel}>
          <Text style={s.cardTitle}>Your Christmas crew 👥</Text>
          {data.members.map(m => <View key={m.id} style={s.member}><Text style={s.avatar}>🎄</Text><Text style={s.memberName}>{m.name}</Text>{m.id === 'me' && <Text style={s.you}>YOU</Text>}</View>)}
          <TextInput accessibilityLabel="Friend name" style={s.input} placeholder="Add a friend's name" placeholderTextColor="#9B9290" value={friendInput} onChangeText={setFriendInput} />
          <TouchableOpacity style={s.primary} onPress={addFriend}><Text style={s.primaryText}>Add friend</Text></TouchableOpacity>
          <TouchableOpacity style={s.secondary} onPress={shareInvite}><Text style={s.secondaryText}>Share circle details</Text></TouchableOpacity>
        </View>}
      </>}
    </ScrollView>
    <View style={s.bottom}><Text style={s.bottomText}>❄️  FRIENDS • TASKS • CHRISTMAS MAGIC  ❄️</Text></View>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF8F2' }, center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFF8F2', padding: 24 },
  hero: { flex: 1, backgroundColor: red, alignItems: 'center', justifyContent: 'center', padding: 24 }, snow: { color: '#FFD9D9', fontSize: 20, marginBottom: 12 },
  logo: { fontSize: 31, fontWeight: '900', color: '#fff', textAlign: 'center' }, subtitle: { fontSize: 14, color: '#FFE4E4', textAlign: 'center', marginTop: 8, marginBottom: 22 },
  panel: { backgroundColor: '#fff', borderRadius: 18, padding: 16, marginBottom: 18, borderWidth: 1, borderColor: '#F1E6DE' },
  cardTitle: { fontSize: 20, fontWeight: '900', color: '#2B2928', marginBottom: 14 },
  input: { backgroundColor: '#F4ECE6', borderRadius: 13, paddingHorizontal: 15, paddingVertical: 14, fontSize: 15, color: '#282525', marginBottom: 10 },
  primary: { backgroundColor: red, borderRadius: 13, padding: 15, alignItems: 'center', marginTop: 3, minHeight: 48, justifyContent: 'center' }, primaryText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  secondary: { borderWidth: 1.5, borderColor: red, borderRadius: 13, padding: 14, alignItems: 'center', marginTop: 10, minHeight: 48 }, secondaryText: { color: red, fontWeight: '800' },
  note: { color: '#8D817B', fontSize: 12, lineHeight: 18, marginTop: 10 }, footer: { backgroundColor: red, color: '#FFE4E4', textAlign: 'center', padding: 14, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  topbar: { backgroundColor: red, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  topKicker: { fontSize: 9, color: '#FFD5D5', fontWeight: '800', letterSpacing: 1.5 }, topTitle: { fontSize: 22, color: '#fff', fontWeight: '900', marginTop: 3 }, signout: { color: '#fff', fontWeight: '700', padding: 8 },
  content: { padding: 16, paddingBottom: 28 }, welcome: { paddingVertical: 10 }, welcomeTitle: { fontSize: 23, fontWeight: '900', color: '#282525' }, welcomeSub: { color: '#8D817B', marginTop: 3 },
  inviteCard: { backgroundColor: green, borderRadius: 18, padding: 17, flexDirection: 'row', alignItems: 'center', marginBottom: 10 }, inviteLabel: { color: '#CDEBD9', fontSize: 9, fontWeight: '900', letterSpacing: 1 }, inviteTitle: { color: '#fff', fontSize: 20, fontWeight: '900', marginTop: 4 }, inviteCode: { color: '#D9F4E3', fontSize: 11, fontWeight: '800', marginTop: 7, letterSpacing: 1.4 },
  inviteButton: { backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 11, borderRadius: 12, minHeight: 44, justifyContent: 'center' }, inviteButtonText: { color: green, fontWeight: '900' },
  offlineNotice: { backgroundColor: '#FFF0D9', padding: 11, borderRadius: 12, marginBottom: 14 }, offlineText: { color: '#77501C', fontSize: 12, lineHeight: 17 },
  tabs: { flexDirection: 'row', backgroundColor: '#F1E6DE', borderRadius: 14, padding: 4, marginBottom: 14 }, tab: { flex: 1, paddingVertical: 11, alignItems: 'center', borderRadius: 11, minHeight: 44, justifyContent: 'center' }, tabActive: { backgroundColor: '#fff' }, tabText: { fontSize: 12, fontWeight: '800', color: '#8D817B' }, tabTextActive: { color: red },
  fieldLabel: { color: '#8D817B', fontSize: 10, fontWeight: '900', marginBottom: 8, letterSpacing: 1 }, personChip: { backgroundColor: '#F1E6DE', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 22, marginRight: 8 }, personChipActive: { backgroundColor: green }, personChipText: { color: '#594D47', fontWeight: '800' },
  sectionTitle: { fontSize: 19, fontWeight: '900', color: '#292625', marginBottom: 10 }, taskCard: { backgroundColor: '#fff', borderRadius: 15, padding: 14, marginBottom: 9, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: '#F1E6DE' },
  check: { width: 38, height: 44, justifyContent: 'center', alignItems: 'center' }, taskTitle: { fontSize: 15, fontWeight: '800', color: '#282525' }, done: { textDecorationLine: 'line-through', color: '#8D817B' }, taskDetails: { color: '#766B65', fontSize: 12, marginTop: 3 }, taskMeta: { fontSize: 9, fontWeight: '900', color: green, letterSpacing: 1, marginTop: 6 }, delete: { fontSize: 24, color: '#B5A8A0', paddingHorizontal: 7 }, empty: { textAlign: 'center', color: '#8D817B', padding: 20 },
  chatList: { minHeight: 80, maxHeight: 360, marginBottom: 12 }, bubble: { alignSelf: 'flex-start', backgroundColor: '#F1E6DE', padding: 12, borderRadius: 14, marginBottom: 8, maxWidth: '85%' }, myBubble: { alignSelf: 'flex-end', backgroundColor: '#DDF1E4' }, author: { color: green, fontWeight: '900', fontSize: 10, marginBottom: 4 }, messageText: { color: '#302B28', fontSize: 14 },
  member: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3ECE7' }, avatar: { fontSize: 22, marginRight: 12 }, memberName: { fontWeight: '800', color: '#302B28', flex: 1 }, you: { fontSize: 10, color: green, fontWeight: '900' },
  bottom: { borderTopWidth: 1, borderTopColor: '#F0E4DD', padding: 12, alignItems: 'center' }, bottomText: { fontSize: 9, color: '#A3958C', fontWeight: '900', letterSpacing: 1 }
});
