import { View, Text, TextInput, Pressable, StyleSheet, Alert } from 'react-native';
import { useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';
const API=process.env.EXPO_PUBLIC_API_URL||'http://localhost:8000/api/v1';
export default function Login() {
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false);
  async function submit() { setBusy(true);try { const r=await fetch(`${API}/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});const d=await r.json();if(!r.ok)throw new Error(d.detail||'Login failed');await SecureStore.setItemAsync('cp_access',d.access_token);await SecureStore.setItemAsync('cp_refresh',d.refresh_token);router.replace('/dashboard'); } catch(e) { Alert.alert('Unable to sign in',e instanceof Error?e.message:'Unknown error'); } finally { setBusy(false); } }
  return <View style={s.wrap}><Text style={s.title}>Sign in</Text><TextInput placeholder="Email" placeholderTextColor="#8090aa" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} style={s.input}/><TextInput placeholder="Password" placeholderTextColor="#8090aa" secureTextEntry value={password} onChangeText={setPassword} style={s.input}/><Pressable onPress={submit} style={s.button}><Text style={s.btnText}>{busy?'Signing in…':'Sign in'}</Text></Pressable></View>;
}
const s=StyleSheet.create({wrap:{flex:1,justifyContent:'center',padding:24,backgroundColor:'#080d18'},title:{fontSize:32,fontWeight:'800',color:'#fff',marginBottom:24},input:{backgroundColor:'#101a2a',borderColor:'#31415c',borderWidth:1,borderRadius:9,padding:14,color:'#fff',marginBottom:14},button:{backgroundColor:'#65e0c1',padding:15,borderRadius:10,alignItems:'center'},btnText:{fontWeight:'800',color:'#07131b'}});
