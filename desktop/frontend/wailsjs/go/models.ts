export namespace main {
	
	export class Config {
	    installDir: string;
	    backendUrl: string;
	    stackPort: string;
	
	    static createFrom(source: any = {}) {
	        return new Config(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.installDir = source["installDir"];
	        this.backendUrl = source["backendUrl"];
	        this.stackPort = source["stackPort"];
	    }
	}

}

