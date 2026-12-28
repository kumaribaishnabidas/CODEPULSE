import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Link } from 'expo-router';
export default function Home() {
  return <View style={s.wrap}><Text style={s.brand}>CODE<Text style={{color:'#65e0c1'}}>PULSE</Text></Text><Text style={s.title}>See the work behind the code.</Text><Text style={s.copy}>Developer intelligence from real repository activity.</Text><Link href="/login" asChild><Pressable style={s.button}><Text style={s.buttonText}>Sign in</Text></Pressable></Link><Link href="/register" style={s.link}>Create account</Link></View>;
}
const s=StyleSheet.create({wrap:{flex:1,justifyContent:'center',padding:28,backgroundColor:'#080d18'},brand:{fontSize:24,fontWeight:'800',color:'#fff'},title:{fontSize:36,fontWeight:'800',color:'#fff',marginTop:50},copy:{fontSize:16,color:'#aab5ca',marginTop:16,lineHeight:25},button:{backgroundColor:'#65e0c1',padding:15,borderRadius:10,marginTop:28,alignItems:'center'},buttonText:{color:'#07131b',fontWeight:'800'},link:{color:'#65e0c1',marginTop:20}});
