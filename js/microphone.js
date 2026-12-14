// An AudioWorklet receives mono samples on the audio thread. No microphone
// signal is sent to the speakers. Only complete 40 ms blocks cross threads.
class YearlineMicrophone extends AudioWorkletProcessor {
  constructor(){
    super();
    this.block=new Float32Array(Math.round(sampleRate*.04));
    this.pos=0;
  }
  process(inputs){
    const input=inputs[0]?.[0];
    if(!input)return true;
    let offset=0;
    while(offset<input.length){
      const count=Math.min(this.block.length-this.pos,input.length-offset);
      this.block.set(input.subarray(offset,offset+count),this.pos);
      this.pos+=count;offset+=count;
      if(this.pos===this.block.length){
        this.port.postMessage(this.block,[this.block.buffer]);
        this.block=new Float32Array(Math.round(sampleRate*.04));this.pos=0;
      }
    }
    return true;
  }
}
registerProcessor('yearline-microphone',YearlineMicrophone);
