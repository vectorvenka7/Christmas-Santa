import 'react-native-url-polyfill/auto';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, SafeAreaView, ScrollView, Share, StatusBar,
  StyleSheet, Text, TextInput, TouchableOpacity, View
} from 'react-native';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
const supabase: SupabaseClient | null =
  supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

type Group = { id: string; name: string; invite_code: string };
type Task = { id: string; title: string; details: string; status: 'pending' | 'done'; assigned_to: string; created_by: string };
type Message = { id: string; body: string; user_id: string; created_at: string };

const red = '#B91C2C';
const green = '#176B45';

export default function App() {
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [groupName, setGroupName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDetails, setTaskDetails] = useState('');
  const [chatText, setChatText] = useState('');
  const [group, setGroup] = useState<Group | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [tab, setTab] = useState<'tasks' | 'chat' | 'group'>('tasks');
  const [busy, setBusy] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session?.user) loadGroups();
    else { setGroups([]); setGroup(null); }
  }, [session?.user?.id]);

  useEffect(() => {
    if (!group || !supabase) return;
    loadGroupData();
    const channel = supabase.channel('group-' + group.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks', filter: 'group_id=eq.' + group.id }, loadGroupData)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: 'group_id=eq.' + group.id }, loadMessages)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [group?.id]);

  async function ensureProfile(user: any) {
    if (!supabase || !user) return;
    await supabase.from('profiles').upsert({
      id: user.id,
      display_name: name.trim() || user.email?.split('@')[0] || 'Santa Friend'
    });
  }

  async function authenticate() {
    if (!supabase) return;
    if (!email.trim() || !password) return Alert.alert('Missing details', 'Enter your email and password.');
    setBusy(true);
    const result = authMode === 'signup'
      ? await supabase.auth.signUp({ email: email.trim(), password })
      : await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (result.error) Alert.alert('Account', result.error.message);
    else if (result.data.user) await ensureProfile(result.data.user);
  }

  async function guestLogin() {
    if (!supabase) return;
    setBusy(true);
    const { data, error } = await supabase.auth.signInAnonymously();
    setBusy(false);
    if (error) Alert.alert('Guest access', error.message + ' Enable Anonymous Sign-Ins in Supabase Authentication settings.');
    else if (data.user) await ensureProfile(data.user);
  }

  async function loadGroups() {
    if (!supabase || !session?.user) return;
    const { data, error } = await supabase.from('group_members')
      .select('friend_groups(id,name,invite_code)').eq('user_id', session.user.id);
    if (error) return;
    const list = (data ?? []).map((row: any) => row.friend_groups).filter(Boolean) as Group[];
    setGroups(list);
    if (!group && list.length) setGroup(list[0]);
  }

  async function loadGroupData() {
    if (!supabase || !group) return;
    const [{ data: taskRows }, { data: memberRows }] = await Promise.all([
      supabase.from('tasks').select('*').eq('group_id', group.id).order('created_at', { ascending: false }),
      supabase.from('group_members').select('user_id,profiles(id,display_name)').eq('group_id', group.id)
    ]);
    setTasks((taskRows ?? []) as Task[]);
    setMembers((memberRows ?? []).map((m: any) => m.profiles).filter(Boolean));
    loadMessages();
  }

  async function loadMessages() {
    if (!supabase || !group) return;
    const { data } = await supabase.from('messages').select('*').eq('group_id', group.id)
      .order('created_at', { ascending: true }).limit(100);
    setMessages((data ?? []) as Message[]);
  }

  async function createGroup() {
    if (!supabase || !session?.user || !groupName.trim()) return;
    setBusy(true);
    const { data, error } = await supabase.from('friend_groups')
      .insert({ name: groupName.trim(), created_by: session.user.id }).select().single();
    if (!error && data) {
      const joined = await supabase.from('group_members').insert({ group_id: data.id, user_id: session.user.id });
      if (joined.error) Alert.alert('Group', joined.error.message);
      else { setGroup(data as Group); setGroups(prev => [...prev, data as Group]); setGroupName(''); }
    } else Alert.alert('Group', error?.message ?? 'Could not create group.');
    setBusy(false);
  }

  async function joinGroup() {
    if (!supabase || !inviteCode.trim()) return;
    setBusy(true);
    const { data, error } = await supabase.rpc('join_group_by_code', { code: inviteCode.trim() });
    if (error) Alert.alert('Join group', error.message);
    else {
      const { data: found } = await supabase.from('friend_groups').select('*').eq('id', data).single();
      if (found) { setGroup(found as Group); setGroups(prev => [...prev.filter(g => g.id !== found.id), found as Group]); }
      setInviteCode('');
    }
    setBusy(false);
  }

  async function addTask() {
    if (!supabase || !group || !session?.user || !taskTitle.trim()) return;
    const target = members.find(m => m.id !== session.user.id) ?? members[0];
    if (!target) return Alert.alert('No friends yet', 'Invite a friend to your group first.');
    const { error } = await supabase.from('tasks').insert({
      group_id: group.id, created_by: session.user.id, assigned_to: target.id,
      title: taskTitle.trim(), details: taskDetails.trim()
    });
    if (error) Alert.alert('Task', error.message);
    else { setTaskTitle(''); setTaskDetails(''); loadGroupData(); }
  }

  async function completeTask(task: Task) {
    if (!supabase || !session?.user) return;
    const { error } = await supabase.from('tasks').update({
      status: task.status === 'done' ? 'pending' : 'done',
      completed_at: task.status === 'done' ? null : new Date().toISOString()
    }).eq('id', task.id);
    if (error) Alert.alert('Task', error.message);
    else loadGroupData();
  }

  async function sendMessage() {
    if (!supabase || !group || !session?.user || !chatText.trim()) return;
    const { error } = await supabase.from('messages').insert({
      group_id: group.id, user_id: session.user.id, body: chatText.trim()
    });
    if (error) Alert.alert('Chat', error.message);
    else { setChatText(''); loadMessages(); }
  }

  async function inviteFriends() {
    if (!group) return;
    const link = 'https://christmassanta.app/join/' + group.invite_code;
    await Share.share({ message: '🎅 Join my Christmas Santa group "' + group.name + '"!\nInvite code: ' + group.invite_code + '\nJoin link: ' + link });
  }

  if (loading) return <View style={s.center}><ActivityIndicator color={red} size="large" /></View>;
  if (!supabase) return <SafeAreaView style={s.center}>
    <Text style={s.logo}>🎅 Christmas Santa</Text>
    <Text style={s.subtitle}>Connect your Supabase project to bring your friend group online.</Text>
    <Text style={s.help}>Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to your .env file, then follow the setup guide in README.md.</Text>
  </SafeAreaView>;

  if (!session) return <SafeAreaView style={s.screen}>
    <StatusBar barStyle="light-content" />
    <View style={s.hero}>
      <Text style={s.snow}>❄️  ✨  ❄️</Text>
      <Text style={s.logo}>🎅 Christmas Santa</Text>
      <Text style={s.subtitle}>Make a little magic. One task at a time.</Text>
      <View style={s.authCard}>
        <Text style={s.cardTitle}>{authMode === 'signin' ? 'Welcome back!' : 'Join the Christmas crew'}</Text>
        {authMode === 'signup' && <TextInput style={s.input} placeholder="Your display name" placeholderTextColor="#9B9290" value={name} onChangeText={setName} />}
        <TextInput style={s.input} placeholder="Email address" placeholderTextColor="#9B9290" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
        <TextInput style={s.input} placeholder="Password" placeholderTextColor="#9B9290" secureTextEntry value={password} onChangeText={setPassword} />
        <TouchableOpacity style={s.primary} onPress={authenticate} disabled={busy}><Text style={s.primaryText}>{busy ? 'Please wait…' : authMode === 'signin' ? 'Sign in' : 'Create account'}</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => setAuthMode(authMode === 'signin' ? 'signup' : 'signin')}><Text style={s.link}>{authMode === 'signin' ? 'New here? Create an account' : 'Already a member? Sign in'}</Text></TouchableOpacity>
        <View style={s.or}><View style={s.line}/><Text style={s.muted}>OR</Text><View style={s.line}/></View>
        <TouchableOpacity style={s.secondary} onPress={guestLogin} disabled={busy}><Text style={s.secondaryText}>Continue as guest</Text></TouchableOpacity>
      </View>
    </View>
    <Text style={s.footer}>MADE FOR FRIENDS • BUILT FOR CHRISTMAS 🎄</Text>
  </SafeAreaView>;

  return <SafeAreaView style={s.screen}>
    <StatusBar barStyle="light-content" />
    <View style={s.topbar}>
      <View><Text style={s.topKicker}>LET'S SPREAD SOME JOY</Text><Text style={s.topTitle}>🎅 Christmas Santa</Text></View>
      <TouchableOpacity onPress={() => supabase.auth.signOut()}><Text style={s.signout}>Sign out</Text></TouchableOpacity>
    </View>
    <ScrollView contentContainerStyle={s.content}>
      <View style={s.welcome}><Text style={s.welcomeTitle}>Ho ho hello! 🎄</Text><Text style={s.welcomeSub}>Your little circle of Christmas magic.</Text></View>
      {groups.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.groupStrip}>
        {groups.map(g => <TouchableOpacity key={g.id} onPress={() => setGroup(g)} style={[s.groupChip, group?.id === g.id && s.groupChipActive]}><Text style={[s.groupChipText, group?.id === g.id && {color:'#fff'}]}>{g.name}</Text></TouchableOpacity>)}
      </ScrollView>}
      {!group ? <View style={s.panel}>
        <Text style={s.cardTitle}>Start your Christmas circle</Text>
        <TextInput style={s.input} placeholder="Give your group a name" placeholderTextColor="#9B9290" value={groupName} onChangeText={setGroupName}/>
        <TouchableOpacity style={s.primary} onPress={createGroup}><Text style={s.primaryText}>Create friend group</Text></TouchableOpacity>
        <Text style={s.muted}>Already have an invite code?</Text>
        <TextInput style={s.input} placeholder="Enter invite code" placeholderTextColor="#9B9290" value={inviteCode} onChangeText={setInviteCode} autoCapitalize="characters"/>
        <TouchableOpacity style={s.secondary} onPress={joinGroup}><Text style={s.secondaryText}>Join group</Text></TouchableOpacity>
      </View> : <>
        <View style={s.inviteCard}>
          <View style={{flex:1}}><Text style={s.inviteLabel}>YOUR CHRISTMAS CIRCLE</Text><Text style={s.inviteTitle}>{group.name}</Text><Text style={s.inviteCode}>CODE  {group.invite_code}</Text></View>
          <TouchableOpacity style={s.inviteButton} onPress={inviteFriends}><Text style={s.inviteButtonText}>＋ Invite</Text></TouchableOpacity>
        </View>
        <View style={s.tabs}>
          {(['tasks','chat','group'] as const).map(t => <TouchableOpacity key={t} onPress={() => setTab(t)} style={[s.tab, tab === t && s.tabActive]}><Text style={[s.tabText, tab === t && s.tabTextActive]}>{t === 'tasks' ? '🎁 Tasks' : t === 'chat' ? '💬 Chat' : '👥 Friends'}</Text></TouchableOpacity>)}
        </View>
        {tab === 'tasks' && <>
          <View style={s.panel}>
            <Text style={s.cardTitle}>Give a little Christmas task</Text>
            <TextInput style={s.input} placeholder="Task title" placeholderTextColor="#9B9290" value={taskTitle} onChangeText={setTaskTitle}/>
            <TextInput style={[s.input, {height:76, textAlignVertical:'top'}]} placeholder="Add a fun detail (optional)" placeholderTextColor="#9B9290" value={taskDetails} onChangeText={setTaskDetails} multiline/>
            <TouchableOpacity style={s.primary} onPress={addTask}><Text style={s.primaryText}>Assign to a friend ✨</Text></TouchableOpacity>
            <Text style={s.muted}>Tasks are assigned to a friend in your circle. Add friends to unlock assignments.</Text>
          </View>
          <Text style={s.sectionTitle}>The nice list <Text style={{color:red}}>({tasks.filter(t=>t.status==='done').length}/{tasks.length})</Text></Text>
          {tasks.map(t => <View key={t.id} style={s.taskCard}><TouchableOpacity style={s.check} onPress={() => completeTask(t)}><Text style={{fontSize:19}}>{t.status === 'done' ? '✅' : '⭕'}</Text></TouchableOpacity><View style={{flex:1}}><Text style={[s.taskTitle, t.status==='done' && s.done]}>{t.title}</Text>{!!t.details && <Text style={s.taskDetails}>{t.details}</Text>}<Text style={s.taskMeta}>{t.status === 'done' ? 'COMPLETED' : 'WAITING FOR A LITTLE MAGIC'}</Text></View></View>)}
          {tasks.length === 0 && <Text style={s.empty}>No tasks yet. Start the fun by assigning the first one! 🎄</Text>}
        </>}
        {tab === 'chat' && <View style={s.panel}><Text style={s.cardTitle}>Christmas chat 💬</Text><View style={s.chatList}>{messages.map(m => <View key={m.id} style={[s.bubble, m.user_id === session.user.id && s.myBubble]}><Text style={s.messageText}>{m.body}</Text></View>)}</View><TextInput style={s.input} placeholder="Write a message…" placeholderTextColor="#9B9290" value={chatText} onChangeText={setChatText}/><TouchableOpacity style={s.primary} onPress={sendMessage}><Text style={s.primaryText}>Send message</Text></TouchableOpacity></View>}
        {tab === 'group' && <View style={s.panel}><Text style={s.cardTitle}>Your Christmas crew 👥</Text>{members.map(m => <View key={m.id} style={s.member}><Text style={s.avatar}>🎄</Text><Text style={s.memberName}>{m.display_name}</Text>{m.id === session.user.id && <Text style={s.you}>YOU</Text>}</View>)}<TouchableOpacity style={s.primary} onPress={inviteFriends}><Text style={s.primaryText}>Share invite link</Text></TouchableOpacity></View>}
      </>}
    </ScrollView>
    <View style={s.bottom}><Text style={s.bottomText}>❄️  FRIENDS • TASKS • CHRISTMAS MAGIC  ❄️</Text></View>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  screen:{flex:1,backgroundColor:'#FFF8F2'}, center:{flex:1,justifyContent:'center',alignItems:'center',backgroundColor:'#FFF8F2',padding:24},
  hero:{flex:1,backgroundColor:red,alignItems:'center',justifyContent:'center',padding:24}, snow:{color:'#FFD9D9',fontSize:20,marginBottom:12},
  logo:{fontSize:31,fontWeight:'900',color:'#fff',textAlign:'center'}, subtitle:{fontSize:14,color:'#FFE4E4',textAlign:'center',marginTop:8,marginBottom:22},
  authCard:{width:'100%',backgroundColor:'#FFF8F2',borderRadius:24,padding:20}, cardTitle:{fontSize:20,fontWeight:'900',color:'#2B2928',marginBottom:14},
  input:{backgroundColor:'#F4ECE6',borderRadius:13,paddingHorizontal:15,paddingVertical:14,fontSize:15,color:'#282525',marginBottom:10},
  primary:{backgroundColor:red,borderRadius:13,padding:15,alignItems:'center',marginTop:3},primaryText:{color:'#fff',fontSize:15,fontWeight:'800'},
  secondary:{borderWidth:1.5,borderColor:red,borderRadius:13,padding:14,alignItems:'center',marginTop:10},secondaryText:{color:red,fontWeight:'800'},
  link:{color:red,textAlign:'center',fontWeight:'700',marginTop:14},or:{flexDirection:'row',alignItems:'center',gap:10,marginTop:16},line:{height:1,backgroundColor:'#E5D8D1',flex:1},muted:{color:'#8D817B',fontSize:12,marginTop:10},
  footer:{backgroundColor:red,color:'#FFE4E4',textAlign:'center',padding:14,fontSize:10,fontWeight:'800',letterSpacing:1},
  topbar:{backgroundColor:red,paddingHorizontal:20,paddingTop:12,paddingBottom:18,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
  topKicker:{fontSize:9,color:'#FFD5D5',fontWeight:'800',letterSpacing:1.5},topTitle:{fontSize:22,color:'#fff',fontWeight:'900',marginTop:3},signout:{color:'#fff',fontWeight:'700'},
  content:{padding:16,paddingBottom:28},welcome:{paddingVertical:10},welcomeTitle:{fontSize:25,fontWeight:'900',color:'#282525'},welcomeSub:{color:'#8D817B',marginTop:3},
  groupStrip:{marginBottom:14},groupChip:{backgroundColor:'#F1E6DE',paddingHorizontal:16,paddingVertical:10,borderRadius:30,marginRight:8},groupChipActive:{backgroundColor:red},groupChipText:{fontWeight:'800',color:'#594D47'},
  inviteCard:{backgroundColor:green,borderRadius:18,padding:17,flexDirection:'row',alignItems:'center',marginBottom:14},inviteLabel:{color:'#CDEBD9',fontSize:9,fontWeight:'900',letterSpacing:1},inviteTitle:{color:'#fff',fontSize:20,fontWeight:'900',marginTop:4},inviteCode:{color:'#D9F4E3',fontSize:11,fontWeight:'800',marginTop:7,letterSpacing:1.4},
  inviteButton:{backgroundColor:'#fff',paddingHorizontal:14,paddingVertical:11,borderRadius:12},inviteButtonText:{color:green,fontWeight:'900'},
  tabs:{flexDirection:'row',backgroundColor:'#F1E6DE',borderRadius:14,padding:4,marginBottom:14},tab:{flex:1,paddingVertical:11,alignItems:'center',borderRadius:11},tabActive:{backgroundColor:'#fff'},tabText:{fontSize:12,fontWeight:'800',color:'#8D817B'},tabTextActive:{color:red},
  panel:{backgroundColor:'#fff',borderRadius:18,padding:16,marginBottom:18,borderWidth:1,borderColor:'#F1E6DE'},sectionTitle:{fontSize:19,fontWeight:'900',color:'#292625',marginBottom:10},
  taskCard:{backgroundColor:'#fff',borderRadius:15,padding:14,marginBottom:9,flexDirection:'row',alignItems:'center',gap:12,borderWidth:1,borderColor:'#F1E6DE'},check:{width:34,height:40,justifyContent:'center',alignItems:'center'},taskTitle:{fontSize:15,fontWeight:'800',color:'#282525'},done:{textDecorationLine:'line-through',color:'#8D817B'},taskDetails:{color:'#766B65',fontSize:12,marginTop:3},taskMeta:{fontSize:9,fontWeight:'900',color:green,letterSpacing:1,marginTop:6},empty:{textAlign:'center',color:'#8D817B',padding:20},
  chatList:{minHeight:140,maxHeight:360,marginBottom:12},bubble:{alignSelf:'flex-start',backgroundColor:'#F1E6DE',padding:12,borderRadius:14,marginBottom:8,maxWidth:'85%'},myBubble:{alignSelf:'flex-end',backgroundColor:'#DDF1E4'},messageText:{color:'#302B28',fontSize:14},
  member:{flexDirection:'row',alignItems:'center',paddingVertical:12,borderBottomWidth:1,borderBottomColor:'#F3ECE7'},avatar:{fontSize:22,marginRight:12},memberName:{fontWeight:'800',color:'#302B28',flex:1},you:{fontSize:10,color:green,fontWeight:'900'},
  bottom:{borderTopWidth:1,borderTopColor:'#F0E4DD',padding:12,alignItems:'center'},bottomText:{fontSize:9,color:'#A3958C',fontWeight:'900',letterSpacing:1}
});